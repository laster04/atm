import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { EmptyState, MatchRow, Panel, Segments } from '@/components/public';
import { APP_TIME_ZONE, getLocale, zonedDayKey } from '@/utils/date';
import { byDate, byDateDesc, isPast, isUndated } from '@/utils/form';
import { formatParts, profileFor } from '@/utils/sportProfiles';
import type { Game, SportType } from '@types';
import { ScheduleView, TabSeasonDetailType } from '../tabs';
import TeamSelect from './TeamSelect';

/** The month a game falls in, named with the year once it is not this one. */
function monthName(game: Game, language: string): string {
	const sameYear = zonedDayKey(game.date!).slice(0, 4) === zonedDayKey(new Date()).slice(0, 4);
	const name = new Intl.DateTimeFormat(getLocale(language), {
		month: 'long', ...(sameYear ? {} : { year: 'numeric' }), timeZone: APP_TIME_ZONE,
	}).format(new Date(game.date!));
	return name.charAt(0).toUpperCase() + name.slice(1);
}

/** What is to come and what has been played, by month, for the whole season or one team. */
export default function ScheduleList({ games, sport }: { games: Game[]; sport?: SportType }) {
	const { t, i18n } = useTranslation();
	const [searchParams, setSearchParams] = useSearchParams();
	const [showUndated, setShowUndated] = useState(false);
	const profile = profileFor(sport);

	if (games.length === 0) return <EmptyState title={t('seasonDetail.schedule.noGames')} />;

	const teamId = searchParams.get('team') ?? '';
	const teams = new Map(games.flatMap((game) => [game.homeTeam, game.awayTeam]).filter((team) => !!team).map((team) => [team.id, team]));
	const shown = teams.has(teamId) ? games.filter((game) => game.homeTeamId === teamId || game.awayTeamId === teamId) : games;
	const past = shown.filter(isPast).sort(byDateDesc);
	const undated = shown.filter(isUndated);
	const programme = shown.filter((game) => !isPast(game) && !isUndated(game)).sort(byDate);

	// A season that is over opens on its results.
	const asked = searchParams.get('scheduleType');
	const view = asked === ScheduleView.RESULTS || (!asked && games.every(isPast)) ? ScheduleView.RESULTS : ScheduleView.PROGRAMME;
	const open = (next: { view?: ScheduleView; team?: string }) => {
		const team = next.team ?? teamId;
		setSearchParams({ tab: TabSeasonDetailType.SCHEDULE, scheduleType: next.view ?? view, ...(team && { team }) }, { replace: true });
	};

	const caption = (game: Game) => [
		game.playoffSeries && t('playoff.gameLabel', { round: t(`playoff.rounds.${game.playoffSeries.round}`) }),
		isPast(game)
			? formatParts(game.periodScores, profile).replace(/[()]/g, '')
			: game.round != null && t('seasonDetail.schedule.round', { round: game.round }),
		!isPast(game) && game.location,
	].filter(Boolean).join(' · ');

	const list = view === ScheduleView.RESULTS ? past : programme;
	const months = new Map<string, Game[]>();
	for (const game of list) {
		const name = game.date ? monthName(game, i18n.language) : t('public.match.noDate');
		months.set(name, [...(months.get(name) ?? []), game]);
	}
	const rows = (some: Game[]) => (
		<div className="lg:grid lg:grid-cols-2">
			{some.map((game) => <MatchRow key={game.id} game={game} caption={caption(game)} />)}
		</div>
	);

	return (
		<div className="flex flex-col gap-3.5">
			<div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
				<Segments
					options={([[ScheduleView.PROGRAMME, programme.length + undated.length], [ScheduleView.RESULTS, past.length]] as const)
						.map(([value, count]) => ({ value, label: `${t(`seasonDetail.schedule.view.${value}`)} (${count})` }))}
					value={view}
					onChange={(value) => open({ view: value })}
				/>
				<TeamSelect teams={[...teams.values()]} value={teams.has(teamId) ? teamId : ''} onChange={(team) => open({ team })} />
			</div>

			{list.length === 0 && (view === ScheduleView.RESULTS || undated.length === 0) && (
				<EmptyState title={t(`seasonDetail.schedule.empty.${view}`)} />
			)}
			{[...months].map(([name, some]) => <Panel key={name} flush title={name}>{rows(some)}</Panel>)}

			{view === ScheduleView.PROGRAMME && undated.length > 0 && (
				<section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
					<button
						type="button"
						aria-expanded={showUndated}
						onClick={() => setShowUndated((value) => !value)}
						className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left sm:px-5"
					>
						<span className="flex flex-1 flex-col">
							<span className="text-[15px] font-bold">{t('seasonDetail.schedule.undated')}</span>
							<span className="text-[13px] text-subtle-foreground">{t('public.games.count', { count: undated.length })}</span>
						</span>
						<ChevronDown className={`size-5 transition-transform ${showUndated ? 'rotate-180' : ''}`} aria-hidden />
					</button>
					{showUndated && <div className="border-t border-border">{rows(undated)}</div>}
				</section>
			)}
		</div>
	);
}
