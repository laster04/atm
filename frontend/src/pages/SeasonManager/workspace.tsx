import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/context/AuthContext';
import { gameApi, inviteApi, registrationApi, seasonApi, teamApi } from '@/services/api';
import type { Game, GroupTable, ManagerInvite, RegistrationSettings, Season, Team } from '@types';
import { hasLiveGames, LIVE_REFRESH_MS } from '@/utils/liveTable';
import { sortSeason, type Claims, type SeasonSections } from './seasonGames';

interface SeasonData {
	season: Season;
	teams: Team[];
	games: Game[];
	claims: Claims;
	/** Open invitations to manage the teams. */
	invites: ManagerInvite[];
	/** Null when the sign-up form could not be read. */
	registrations: RegistrationSettings | null;
}

export interface SeasonWorkspaceValue extends SeasonData {
	/** The league's own manager, as opposed to an administrator looking in. */
	isOwn: boolean;
	/** An archived season is a finished record; nothing in it can change. */
	archived: boolean;
	/** One table per division; an undivided season has a single one. */
	tables: GroupTable[];
	sections: SeasonSections;
	refresh: () => Promise<void>;
	/** Puts changed games in place of the old ones. */
	applyGames: (changed: Game[]) => void;
	patchSeason: (changes: Partial<Season>) => void;
	setTeams: (teams: Team[]) => void;
	setInvites: (invites: ManagerInvite[]) => void;
}

const SeasonContext = createContext<SeasonWorkspaceValue | null>(null);

export function useSeason(): SeasonWorkspaceValue {
	const value = useContext(SeasonContext);
	if (!value) throw new Error('useSeason must be used inside SeasonWorkspace');
	return value;
}

const optional = <T,>(request: Promise<{ data: T }>): Promise<T | null> =>
	request.then((res) => res.data).catch(() => null);

const loadClaims = async (seasonId: string): Promise<Claims> => {
	const list = await optional(gameApi.getSeasonResultClaims(seasonId));
	return Object.fromEntries((list ?? []).map((entry) => [entry.gameId, entry]));
};

async function loadSeason(seasonId: string): Promise<SeasonData> {
	const [season, teams, games, claims, invites, registrations] = await Promise.all([
		seasonApi.getById(seasonId).then((res) => res.data),
		teamApi.getBySeason(seasonId).then((res) => res.data),
		gameApi.getBySeason(seasonId).then((res) => res.data),
		loadClaims(seasonId),
		optional(inviteApi.getBySeason(seasonId)),
		optional(registrationApi.getSettings('season', seasonId)),
	]);
	return { season, teams, games, claims, invites: invites ?? [], registrations };
}

/**
 * Everything the season's screens share, loaded once for all of them. Moving
 * from one screen to another shows what is known at once and brings it up to
 * date behind it.
 */
export default function SeasonWorkspace() {
	const { id: seasonId = '' } = useParams<{ id: string }>();
	const { pathname } = useLocation();
	const { t } = useTranslation();
	const { user } = useAuth();
	const [data, setData] = useState<SeasonData | null>(null);
	const [tables, setTables] = useState<GroupTable[]>([]);
	const [failed, setFailed] = useState(false);
	// A slow answer must not overwrite a newer one.
	const latest = useRef(0);

	const refresh = useCallback(async () => {
		const turn = ++latest.current;
		try {
			const next = await loadSeason(seasonId);
			if (turn === latest.current) {
				setData(next);
				setFailed(false);
			}
		} catch {
			if (turn === latest.current) setFailed(true);
		}
	}, [seasonId]);

	useEffect(() => { void refresh(); }, [refresh, pathname]);

	const patch = useCallback((changes: (prev: SeasonData) => Partial<SeasonData>) => {
		// What is still being read was asked for before this change.
		latest.current++;
		setData((prev) => prev && { ...prev, ...changes(prev) });
	}, []);

	const applyGames = useCallback((changed: Game[]) => {
		const byId = new Map(changed.map((game) => [game.id, game]));
		// A saved game comes back without some of what the list carries.
		patch((prev) => ({ games: prev.games.map((game) => ({ ...game, ...byId.get(game.id) })) }));
		// A settled game takes its reports out of question.
		void loadClaims(seasonId).then((claims) => setData((prev) => prev && { ...prev, claims }));
	}, [patch, seasonId]);

	const patchSeason = useCallback((changes: Partial<Season>) =>
		patch((prev) => ({ season: { ...prev.season, ...changes } })), [patch]);
	const setTeams = useCallback((teams: Team[]) => patch(() => ({ teams })), [patch]);
	const setInvites = useCallback((invites: ManagerInvite[]) => patch(() => ({ invites })), [patch]);

	const current = data?.season.id === seasonId ? data : null;
	const games = current?.games;
	const scoring = current?.season.scoring;

	// The table follows the results. While a game is being played it moves with
	// the score, so it re-reads itself; a settled one asks for nothing.
	const live = hasLiveGames(tables.flatMap((table) => table.standings));
	useEffect(() => {
		if (!games) return;
		let stale = false;
		const load = () => seasonApi.getStandingsByGroup(seasonId)
			.then((res) => { if (!stale) setTables(res.data); })
			.catch(() => undefined);
		void load();
		const timer = live ? setInterval(load, LIVE_REFRESH_MS) : undefined;
		return () => { stale = true; clearInterval(timer); };
	}, [seasonId, games, scoring, live]);

	const userId = user?.id;
	const value = useMemo<SeasonWorkspaceValue | null>(() => current && {
		...current,
		isOwn: !!userId && userId === current.season.league?.managerId,
		archived: !!current.season.archivedAt,
		tables,
		sections: sortSeason(current.games, current.claims, { unpaid: current.season.plan === 'UNPAID' }),
		refresh,
		applyGames,
		patchSeason,
		setTeams,
		setInvites,
	}, [current, userId, tables, refresh, applyGames, patchSeason, setTeams, setInvites]);

	if (!value) {
		return (
			<p className="flex min-h-screen items-center justify-center px-4 text-center text-muted-foreground">
				{failed ? t('seasonManagement.notFound') : t('common.loading')}
			</p>
		);
	}

	return (
		<SeasonContext.Provider value={value}>
			<Outlet />
		</SeasonContext.Provider>
	);
}
