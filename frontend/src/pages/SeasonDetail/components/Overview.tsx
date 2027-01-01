import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { MatchRow, Panel } from '@/components/public';
import { formatSeasonDate, getLocale } from '@/utils/date';
import { byDate, byDateDesc, isPast, isUndated } from '@/utils/form';
import { profileFor } from '@/utils/sportProfiles';
import { GameStatus, type Game, type GroupTable, type Season, type TopScorer } from '@types';
import { ScheduleView, TabSeasonDetailType } from '../tabs';
import StandingsTable from './StandingsTable';
import PlayersStatsTable from './PlayersStatsTable';

interface OverviewProps {
	season: Season;
	tables: GroupTable[];
	games: Game[];
	topScorers: TopScorer[];
}

/** What people come for, in the order they ask: what is next, how it ended, who leads. */
export default function Overview({ season, tables, games, topScorers }: OverviewProps) {
	const { t, i18n } = useTranslation();
	const sport = season.league?.sportType;
	const profile = profileFor(sport);
	const archived = !!season.archivedAt;

	const next = games.filter((game) => !isPast(game) && !isUndated(game)).sort(byDate).slice(0, 4);
	const last = games.filter((game) => game.status === GameStatus.COMPLETED).sort(byDateDesc).slice(0, 4);
	const completed = games.filter((game) => game.status === GameStatus.COMPLETED);
	// An archived season has no games left; it kept their count and goals.
	const played = archived ? season.archivedGames ?? 0 : completed.length;
	const goals = archived ? season.archivedGoals ?? 0 : completed.reduce((sum, game) => sum + (game.homeScore ?? 0) + (game.awayScore ?? 0), 0);

	const more = (label: string, tab: TabSeasonDetailType, scheduleType?: ScheduleView) => (
		<Link
			to={{ search: new URLSearchParams({ tab, ...(scheduleType && { scheduleType }) }).toString() }}
			onClick={() => window.scrollTo(0, 0)}
			className="-my-2 flex min-h-9 items-center gap-1 text-sm font-semibold text-primary hover:underline"
		>
			{label}
			<ChevronRight className="size-4" aria-hidden />
		</Link>
	);

	const facts = [
		[t('seasonDetail.overview.gamePlayed'), archived ? played : t('seasonDetail.overview.playedOf', { played, total: games.length })],
		...(played > 0 ? [
			[t(profile.scoreIsPartsWon ? 'seasonDetail.overview.setsTotal' : 'seasonDetail.overview.scoredTotal'), goals],
			[
				t(profile.scoreIsPartsWon ? 'seasonDetail.overview.avgSetsPerGame' : 'seasonDetail.overview.avgGoalsPerGame'),
				(goals / played).toLocaleString(getLocale(i18n.language), { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
			],
		] : []),
		[t('seasonDetail.overview.dates'), `${formatSeasonDate(season.startDate, i18n.language)} – ${formatSeasonDate(season.endDate, i18n.language)}`],
	];

	return (
		<div className="flex flex-col gap-3.5 sm:gap-5">
			<div className={`grid items-start gap-3.5 sm:gap-5 ${archived ? '' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]'}`}>
				{!archived && (
					<div className="flex min-w-0 flex-col gap-3.5 sm:gap-5">
						{(next.length > 0 || last.length === 0) && (
							<Panel
								flush
								title={t('seasonDetail.overview.upcomingGames')}
								action={games.length > 0 && more(t('seasonDetail.schedule.view.upcoming'), TabSeasonDetailType.SCHEDULE, ScheduleView.PROGRAMME)}
							>
								{next.length > 0
									? next.map((game) => <MatchRow key={game.id} game={game} />)
									: <p className="px-5 py-8 text-center text-sm text-subtle-foreground">{t('seasonDetail.schedule.empty.upcoming')}</p>}
							</Panel>
						)}
						{last.length > 0 && (
							<Panel flush title={t('seasonDetail.overview.recentResults')} action={more(t('seasonDetail.schedule.view.recent'), TabSeasonDetailType.SCHEDULE, ScheduleView.RESULTS)}>
								{last.map((game) => <MatchRow key={game.id} game={game} />)}
							</Panel>
						)}
					</div>
				)}
				<div className="flex min-w-0 flex-col gap-3.5 sm:gap-5">
					<StandingsTable compact tables={tables} games={games} sport={sport} archived={archived} action={more(t('seasonDetail.overview.details'), TabSeasonDetailType.STANDINGS)} />
					{topScorers.length > 0 && profile.stats.length > 0 && (
						<PlayersStatsTable compact topScorers={topScorers} sport={sport} action={more(t('seasonDetail.overview.allPlayers'), TabSeasonDetailType.PLAYERS)} />
					)}
				</div>
			</div>
			<dl className="flex flex-wrap gap-x-6 gap-y-1.5 px-1 text-sm">
				{facts.map(([label, value]) => (
					<div key={label} className="flex gap-1.5">
						<dt className="text-subtle-foreground">{label}:</dt>
						<dd className="font-semibold">{value}</dd>
					</div>
				))}
			</dl>
		</div>
	);
}
