import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { gameApi, playerApi, seasonApi, teamApi, teamEventApi } from '@/services/api';
import type {
	AttendanceOverview,
	MatchAttendance,
	Player,
	PlayerPaymentType,
	ResultClaimsView,
	Standing,
	Team,
	TeamEvent,
} from '@types';
import { awaitsResult, buildProgram, type ProgramItem } from './program';

/** A season left without results would otherwise ask about every game it had. */
const RESULTS_CHECKED = 5;

interface WorkspaceData {
	team: Team;
	players: Player[];
	/** Null when the calendar could not be read. */
	events: TeamEvent[] | null;
	overview: AttendanceOverview | null;
	/** Where the results of the latest games without one stand, by game. */
	claims: Record<string, ResultClaimsView>;
	standing?: Standing;
}

export interface Workspace extends WorkspaceData {
	/** The team's own manager, as opposed to the league side looking in. */
	isOwn: boolean;
	/** Payments are between the team and its manager. */
	seesPayments: boolean;
	program: ProgramItem[];
	/** Matches played and not paid for, over all players. */
	owed: number;
	refresh: () => Promise<void>;
	patchTeam: (changes: Partial<Team>) => void;
	/** Marks a match paid or takes it back; the screen changes at once. */
	setPaid: (eventId: string, playerId: string, paid: boolean) => Promise<void>;
	setPaymentType: (playerId: string, paymentType: PlayerPaymentType) => void;
}

const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
	const workspace = useContext(WorkspaceContext);
	if (!workspace) throw new Error('useWorkspace must be used inside TeamWorkspace');
	return workspace;
}

const optional = <T,>(request: Promise<{ data: T }>): Promise<T | null> =>
	request.then((res) => res.data).catch(() => null);

async function loadWorkspace(teamId: string): Promise<WorkspaceData> {
	const [team, players, events, overview] = await Promise.all([
		teamApi.getById(teamId).then((res) => res.data),
		playerApi.getByTeam(teamId).then((res) => res.data),
		optional(teamEventApi.getByTeam(teamId)),
		optional(teamEventApi.getOverview(teamId)),
	]);
	const awaiting = (team.games ?? []).filter((game) => awaitsResult(game)).slice(-RESULTS_CHECKED);
	const [standing, ...views] = await Promise.all([
		team.season ? optional(seasonApi.getTeamStanding(team.season.id, team.id)) : null,
		...awaiting.map((game) => optional(gameApi.getResultClaims(game.id))),
	]);
	const claims = Object.fromEntries(
		awaiting.flatMap((game, i) => (views[i] ? [[game.id, views[i] as ResultClaimsView]] : []))
	);
	return { team, players, events, overview, claims, standing: (standing as Standing | null) ?? undefined };
}

/**
 * Everything the team's screens share, loaded once for all of them. Moving from
 * one screen to another shows what is known at once and brings it up to date
 * behind it, so a payment ticked on a match is already gone from the list.
 */
export default function TeamWorkspace() {
	const { id: teamId = '' } = useParams<{ id: string }>();
	const { pathname } = useLocation();
	const { t } = useTranslation();
	const { user, isAdmin, canManageTeam } = useAuth();
	const [data, setData] = useState<WorkspaceData | null>(null);
	const [failed, setFailed] = useState(false);
	// A slow answer must not overwrite a newer one.
	const latest = useRef(0);

	const refresh = useCallback(async () => {
		const turn = ++latest.current;
		try {
			const next = await loadWorkspace(teamId);
			if (turn === latest.current) {
				setData(next);
				setFailed(false);
			}
		} catch {
			if (turn === latest.current) setFailed(true);
		}
	}, [teamId]);

	useEffect(() => { void refresh(); }, [refresh, pathname]);

	const patchCell = useCallback((eventId: string, playerId: string, cell: MatchAttendance) =>
		setData((prev) => prev?.overview ? {
			...prev,
			overview: {
				...prev.overview,
				players: prev.overview.players.map((p) =>
					p.id === playerId && p.matches[eventId] ? { ...p, matches: { ...p.matches, [eventId]: cell } } : p),
			},
		} : prev), []);

	const setPaid = useCallback(async (eventId: string, playerId: string, paid: boolean) => {
		patchCell(eventId, playerId, paid ? 'PAID' : 'OWES');
		try {
			await teamEventApi.setPaid(eventId, playerId, paid);
		} catch {
			patchCell(eventId, playerId, paid ? 'OWES' : 'PAID');
			toast.error(t('teamManagement.attendance.payError'));
		}
	}, [patchCell, t]);

	const patchTeam = useCallback((changes: Partial<Team>) =>
		setData((prev) => prev && { ...prev, team: { ...prev.team, ...changes } }), []);

	const setPaymentType = useCallback((playerId: string, paymentType: PlayerPaymentType) =>
		setData((prev) => prev?.overview ? {
			...prev,
			overview: {
				...prev.overview,
				players: prev.overview.players.map((p) => (p.id === playerId ? { ...p, paymentType } : p)),
			},
		} : prev), []);

	const current = data?.team.id === teamId ? data : null;
	const userId = user?.id;
	const admin = isAdmin();
	const workspace = useMemo<Workspace | null>(() => {
		if (!current) return null;
		const isOwn = !!userId && userId === current.team.managerId;
		return {
			...current,
			isOwn,
			seesPayments: admin || isOwn,
			program: buildProgram(current.team.games ?? [], current.events ?? []),
			owed: (current.overview?.players ?? []).reduce(
				(sum, player) => sum + Object.values(player.matches).filter((cell) => cell === 'OWES').length, 0),
			refresh,
			patchTeam,
			setPaid,
			setPaymentType,
		};
	}, [current, userId, admin, refresh, patchTeam, setPaid, setPaymentType]);

	if (!workspace) {
		return (
			<p className="flex min-h-screen items-center justify-center px-4 text-center text-muted-foreground">
				{failed ? t('teamDetail.notFound') : t('common.loading')}
			</p>
		);
	}

	if (!canManageTeam(workspace.team.managerId)) {
		return (
			<div className="flex min-h-screen flex-col items-center justify-center gap-2 px-4 text-center">
				<h1 className="text-2xl font-bold text-destructive-strong">{t('myTeams.accessDenied')}</h1>
				<p className="text-subtle-foreground">{t('myTeams.noPrivileges')}</p>
			</div>
		);
	}

	return (
		<WorkspaceContext.Provider value={workspace}>
			<Outlet />
		</WorkspaceContext.Provider>
	);
}
