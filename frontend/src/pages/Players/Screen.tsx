import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserRound } from 'lucide-react';
import { leagueApi, playerApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type { League, PublicPlayer } from '@types';
import { EmptyState, ListHeader, PlayerTable, SearchField, Segments, SelectField } from '@/components/public';

const PAGE_SIZE = 40;
type Sort = 'points' | 'name';

export default function PlayersScreen() {
	const { t } = useTranslation();
	const [players, setPlayers] = useState<PublicPlayer[]>([]);
	const [total, setTotal] = useState(0);
	const [leagues, setLeagues] = useState<League[]>([]);
	const [leagueId, setLeagueId] = useState('');
	const [search, setSearch] = useState('');
	const [sort, setSort] = useState<Sort>('points');
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);

	useDocumentTitle([t('public.players.title')]);

	useEffect(() => {
		leagueApi.getAll()
			.then((res) => setLeagues(res.data))
			.catch((error) => console.error(error));
	}, []);

	useEffect(() => {
		// A slow answer to the previous choice must not replace the current list.
		let current = true;
		setLoading(true);
		const timer = setTimeout(() => {
			playerApi.getPublic({
				search: search.trim() || undefined,
				leagueId: leagueId || undefined,
				sort,
				take: PAGE_SIZE,
			})
				.then((res) => {
					if (!current) return;
					setPlayers(res.data.items);
					setTotal(res.data.total);
				})
				.catch((error) => console.error(error))
				.finally(() => { if (current) setLoading(false); });
		}, 250);
		return () => { current = false; clearTimeout(timer); };
	}, [search, leagueId, sort]);

	const loadMore = () => {
		setLoadingMore(true);
		playerApi.getPublic({
			search: search.trim() || undefined,
			leagueId: leagueId || undefined,
			sort,
			take: PAGE_SIZE,
			skip: players.length,
		})
			.then((res) => setPlayers((current) => [...current, ...res.data.items]))
			.catch((error) => console.error(error))
			.finally(() => setLoadingMore(false));
	};

	return (
		<>
			<ListHeader
				title={t('public.players.title')}
				subtitle={t('public.players.subtitle')}
				crumbs={[{ label: t('public.nav.home'), to: '/' }, { label: t('public.players.title') }]}
			/>

			<div className="mx-auto flex max-w-[1600px] flex-col gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-8 sm:py-6">
				<div className="flex flex-col gap-2.5 sm:gap-3.5 lg:flex-row lg:items-center">
					<SearchField label={t('public.players.searchPlaceholder')} value={search} onChange={setSearch} className="lg:w-80" />
					<SelectField
						label={t('public.teams.leagueFilter')}
						all={t('public.teams.allLeagues')}
						options={leagues.map((league) => ({ value: league.id, label: league.name }))}
						value={leagueId}
						onChange={setLeagueId}
						className="lg:w-64"
					/>
					<Segments
						options={[{ value: 'points', label: t('public.players.sortPoints') }, { value: 'name', label: t('public.players.sortName') }]}
						value={sort}
						onChange={setSort}
						className="lg:ml-auto lg:w-80"
					/>
				</div>

				{loading ? (
					<div className="h-96 animate-pulse rounded-2xl border border-border bg-card" />
				) : players.length === 0 ? (
					<EmptyState
						icon={<UserRound className="size-7" />}
						title={t('public.players.empty')}
						hint={t('public.players.emptyHint')}
					/>
				) : (
					<PlayerTable
						title={t('public.players.count', { count: total })}
						rows={players.map((player) => ({ player, ...player.stats }))}
						sport={leagues.find((league) => league.id === leagueId)?.sportType}
						ranked={sort === 'points'}
						onMore={players.length < total ? loadMore : undefined}
						busy={loadingMore}
					/>
				)}
			</div>
		</>
	);
}
