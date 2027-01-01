import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BarChart3 } from 'lucide-react';
import { gameStatisticApi, leagueApi, seasonApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type { League, Season, TopScorer } from '@types';
import { profileFor } from '@/utils/sportProfiles';
import { EmptyState, ListHeader, PlayerTable, SelectField } from '@/components/public';

const LIMIT = 50;
const STEP = 20;

export default function StatsScreen() {
	const { t } = useTranslation();
	// The filters live in the address, so a table can be sent to somebody.
	const [searchParams, setSearchParams] = useSearchParams();
	const [scorers, setScorers] = useState<TopScorer[]>([]);
	const [leagues, setLeagues] = useState<League[] | null>(null);
	const [seasons, setSeasons] = useState<Season[]>([]);
	const [count, setCount] = useState(STEP);
	const [loading, setLoading] = useState(true);

	useDocumentTitle([t('public.stats.title')]);

	useEffect(() => {
		Promise.all([leagueApi.getAll(), seasonApi.getAll()])
			.then(([leagueRes, seasonRes]) => {
				setLeagues(leagueRes.data);
				setSeasons(seasonRes.data);
			})
			.catch((error) => {
				console.error(error);
				setLeagues([]);
			});
	}, []);

	// Only sports that count something: volleyball keeps no player numbers.
	const sports = [...new Set((leagues ?? []).map((league) => league.sportType))].filter((value) => profileFor(value).stats.length > 0);
	const leagueId = searchParams.get('league') ?? '';
	const seasonId = searchParams.get('season') ?? '';
	// One sport at a time: goals, cards and basketball points do not add up across sports.
	const sport = leagues?.find((league) => league.id === leagueId)?.sportType
		?? sports.find((value) => value === searchParams.get('sport'))
		?? sports[0];
	const leagueOptions = (leagues ?? []).filter((league) => league.sportType === sport);
	const seasonOptions = seasons.filter((season) => leagueId ? season.leagueId === leagueId : leagueOptions.some((league) => league.id === season.leagueId));
	const ready = leagues !== null;

	const open = (next: { sport?: string; league?: string; season?: string }) =>
		setSearchParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)), { replace: true });

	useEffect(() => {
		if (!ready) return;
		// A slow answer to the previous choice must not replace the current table.
		let current = true;
		setLoading(true);
		setCount(STEP);
		gameStatisticApi.getTopScorers({ sport, leagueId: leagueId || undefined, seasonId: seasonId || undefined, limit: LIMIT })
			.then((res) => { if (current) setScorers(res.data); })
			.catch((error) => console.error(error))
			.finally(() => { if (current) setLoading(false); });
		return () => { current = false; };
	}, [ready, sport, leagueId, seasonId]);

	return (
		<>
			<ListHeader
				title={t('public.stats.title')}
				subtitle={t('public.stats.subtitle')}
				crumbs={[{ label: t('public.nav.home'), to: '/' }, { label: t('public.stats.title') }]}
			/>

			<div className="mx-auto flex max-w-[1600px] flex-col gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-8 sm:py-6">
				<div className="grid grid-cols-2 gap-2.5 sm:flex sm:gap-3.5">
					{sports.length > 1 && (
						<SelectField
							label={t('public.stats.sportFilter')}
							options={sports.map((value) => ({ value, label: t(`sports.${value}`) }))}
							value={sport ?? ''}
							onChange={(value) => open({ sport: value })}
							className="col-span-2 sm:w-52"
						/>
					)}
					<SelectField
						label={t('public.teams.leagueFilter')}
						all={t('public.teams.allLeagues')}
						options={leagueOptions.map((league) => ({ value: league.id, label: league.name }))}
						value={leagueId}
						onChange={(value) => open({ sport, league: value })}
					/>
					<SelectField
						label={t('public.stats.seasonFilter')}
						all={t('public.stats.allSeasons')}
						options={seasonOptions.map((season) => ({ value: season.id, label: season.name }))}
						value={seasonId}
						onChange={(value) => open({ sport, league: leagueId, season: value })}
					/>
				</div>

				{loading ? (
					<div className="h-96 animate-pulse rounded-2xl border border-border bg-card" />
				) : scorers.length === 0 ? (
					<EmptyState
						icon={<BarChart3 className="size-7" />}
						title={t(sport && profileFor(sport).stats.length === 0 ? 'stats.none' : 'public.stats.empty')}
						hint={t('public.stats.emptyHint')}
					/>
				) : (
					<PlayerTable
						title={t('seasonDetail.playersStats.title')}
						rows={scorers.slice(0, count)}
						sport={sport}
						action={<span className="text-[13px] text-subtle-foreground">{t('public.stats.scope')}</span>}
						onMore={scorers.length > count ? () => setCount((value) => value + STEP) : undefined}
					/>
				)}
			</div>
		</>
	);
}
