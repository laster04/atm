import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays } from 'lucide-react';
import { gameApi, leagueApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { formatDateShort, zonedDayKey } from '@/utils/date';
import { seasonPath } from '@/utils/addresses';
import { formatParts, profileFor } from '@/utils/sportProfiles';
import { GameStatus, type Game, type League, type PublicGameQuery } from '@types';
import { EmptyState, ListHeader, MatchRow, Panel, Segments, SelectField } from '@/components/public';

const PAGE_SIZE = 40;
type Scope = NonNullable<PublicGameQuery['scope']>;
const SCOPES: Scope[] = ['upcoming', 'live', 'results'];

export default function GamesScreen() {
	const { t, i18n } = useTranslation();
	// Filters live in the URL so a refresh (or a shared link) lands on the same
	// bunch of matches.
	const [searchParams, setSearchParams] = useSearchParams();
	const scopeParam = searchParams.get('scope') as Scope | null;
	const scope: Scope = scopeParam && SCOPES.includes(scopeParam) ? scopeParam : 'upcoming';
	const leagueId = searchParams.get('league') ?? '';
	const [games, setGames] = useState<Game[]>([]);
	const [total, setTotal] = useState(0);
	const [leagues, setLeagues] = useState<League[]>([]);
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);

	const updateFilter = (key: 'scope' | 'league', value: string, fallback = '') => {
		setSearchParams((current) => {
			const next = new URLSearchParams(current);
			if (value && value !== fallback) next.set(key, value);
			else next.delete(key);
			return next;
		}, { replace: true });
	};

	useDocumentTitle([t('public.games.title')]);

	useEffect(() => {
		leagueApi.getAll()
			.then((res) => setLeagues(res.data))
			.catch((error) => console.error(error));
	}, []);

	useEffect(() => {
		// A slow answer to the previous choice must not replace the current list.
		let current = true;
		setLoading(true);
		gameApi.getPublic({ scope, leagueId: leagueId || undefined, take: PAGE_SIZE })
			.then((res) => {
				if (!current) return;
				setGames(res.data.items);
				setTotal(res.data.total);
			})
			.catch((error) => console.error(error))
			.finally(() => { if (current) setLoading(false); });
		return () => { current = false; };
	}, [scope, leagueId]);

	const loadMore = () => {
		setLoadingMore(true);
		gameApi.getPublic({ scope, leagueId: leagueId || undefined, take: PAGE_SIZE, skip: games.length })
			.then((res) => setGames((current) => [...current, ...res.data.items]))
			.catch((error) => console.error(error))
			.finally(() => setLoadingMore(false));
	};

	// A schedule reads as days, not as one long list, so rows are grouped by the
	// date they fall on and undated fixtures collect under one heading.
	const days = useMemo(() => {
		const groups = new Map<string, Game[]>();
		for (const game of games) {
			const key = game.date ? zonedDayKey(game.date) : '';
			groups.set(key, [...(groups.get(key) ?? []), game]);
		}
		return [...groups];
	}, [games]);

	const caption = (game: Game) => [
		game.season?.league?.name,
		game.status === GameStatus.COMPLETED
			? formatParts(game.periodScores, profileFor(game.season?.league?.sportType)).replace(/[()]/g, '')
			: game.location,
	].filter(Boolean).join(' · ');

	return (
		<>
			<ListHeader
				title={t('public.games.title')}
				subtitle={t('public.games.subtitle')}
				crumbs={[{ label: t('public.nav.home'), to: '/' }, { label: t('public.games.title') }]}
			/>

			<div className="mx-auto flex max-w-[1600px] flex-col gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-8 sm:py-6">
				<div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
					<Segments
						options={SCOPES.map((value) => ({ value, label: t(`public.games.scope.${value}`) }))}
						value={scope}
						onChange={(value) => updateFilter('scope', value, 'upcoming')}
					/>
					<SelectField
						label={t('public.teams.leagueFilter')}
						all={t('public.teams.allLeagues')}
						options={leagues.map((league) => ({ value: league.id, label: league.name }))}
						value={leagueId}
						onChange={(value) => updateFilter('league', value)}
						className="sm:ml-auto sm:w-64"
					/>
				</div>

				{loading ? (
					<div className="h-80 animate-pulse rounded-2xl border border-border bg-card" />
				) : games.length === 0 ? (
					<EmptyState
						icon={<CalendarDays className="size-7" />}
						title={t(`public.games.empty.${scope}`)}
						hint={t('public.games.emptyHint')}
					/>
				) : (
					<>
						<div className="grid items-start gap-3.5 sm:gap-5 lg:grid-cols-2">
							{days.map(([day, some]) => (
								<Panel
									key={day || 'undated'}
									flush
									title={day ? formatDateShort(some[0].date, i18n.language) : t('public.games.undated')}
									action={<span className="text-[13px] text-subtle-foreground">{t('public.games.count', { count: some.length })}</span>}
								>
									{some.map((game) => (
										<MatchRow
											key={game.id}
											game={game}
											caption={caption(game)}
											fallback={`${seasonPath(game.season ?? { id: game.seasonId })}?tab=schedule`}
											timeOnly
										/>
									))}
								</Panel>
							))}
						</div>
						{games.length < total && (
							<button
								type="button"
								onClick={loadMore}
								disabled={loadingMore}
								className="h-12 rounded-xl border border-border bg-card px-6 text-[15px] font-semibold shadow-sm hover:bg-muted disabled:opacity-60 sm:mx-auto"
							>
								{t(loadingMore ? 'common.loading' : 'public.loadMore')}
							</button>
						)}
					</>
				)}
			</div>
		</>
	);
}
