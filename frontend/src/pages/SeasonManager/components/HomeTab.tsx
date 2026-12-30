import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CalendarDays, ClipboardList, ClipboardSignature, Clock, FileSpreadsheet, Globe, Mail, Scale, UserPlus } from 'lucide-react';
import { invitesByTarget, managerState } from '@/components/invite/inviteState';
import { card, Empty, quickIcon, quickLink, rows, Section, TaskList, type Task } from '@/components/manager/ui';
import { GameStatus, SeasonStatus } from '@types';
import { isPlayed, NEED_ACTION } from '../seasonGames';
import { useSeason } from '../workspace';
import GameRow from './GameRow';
import { useGameText } from './gameText';
import LeagueTable from './LeagueTable';
import SeasonChecklist from './SeasonChecklist';
import { isSkipped } from './setup';
import Shell, { datesPath, gamePath, HomeHeader, tabPath, viewPath } from './Shell';
import { seasonPath } from '@/utils/addresses';

/** Each result asked for on its own up to here; more of them would push everything else away. */
const RESULTS_LISTED = 4;
const NEXT_GAMES = 4;

/** What the season needs from its manager now, the next games and the things done most often. */
export default function HomeTab() {
	const { t } = useTranslation();
	const { season, teams, games, invites, registrations, tables, sections, archived } = useSeason();
	const text = useGameText();

	const running = season.status === SeasonStatus.ACTIVE && !archived;
	const { waiting } = sections;
	// Rather one line about the rest than a line for a single game.
	const listed = waiting.length > RESULTS_LISTED ? waiting.slice(0, RESULTS_LISTED - 1) : waiting;
	const undated = sections.undated.flatMap((group) => group.games);

	// A league that runs its teams itself is not asked to find managers for them.
	const inviteFor = invitesByTarget(invites, 'teamId');
	const states = teams.map((team) => ({ team, state: managerState(team.managerId ?? team.manager?.id, inviteFor.get(team.id)) }));
	const unmanaged = states.filter(({ state }) => state === 'NONE' || state === 'EXPIRED');
	const usesManagers = states.some(({ state }) => state !== 'NONE') && !isSkipped('managers', season.id);
	const pending = registrations?.capacity.pending ?? 0;

	const names = (list: string[]) => (list.length > 2 ? `${list.slice(0, 2).join(', ')} …` : list.join(', '));

	const tasks: Task[] = archived ? [] : [
		...(season.plan === 'UNPAID' ? [{
			id: 'plan',
			icon: Clock,
			tone: 'normal' as const,
			title: t('leaguePlan.status.UNPAID'),
			text: t('seasonHub.tasks.planText'),
			action: t('seasonHub.actions.choose'),
			to: tabPath(season.id, 'settings'),
		}] : []),
		...listed.map(({ game, need }) => ({
			id: game.id,
			icon: NEED_ACTION[need] === 'decide' ? Scale : ClipboardList,
			tone: 'urgent' as const,
			title: text.need(game, need),
			text: text.teams(game),
			action: t(`seasonHub.actions.${NEED_ACTION[need]}`),
			to: gamePath(season.id, game.id),
		})),
		...(waiting.length > listed.length ? [{
			id: 'results',
			icon: ClipboardList,
			tone: 'urgent' as const,
			title: t('seasonHub.tasks.moreResults', { count: waiting.length - listed.length }),
			text: t('seasonHub.tasks.moreResultsText'),
			action: t('seasonHub.actions.show'),
			to: tabPath(season.id, 'games'),
		}] : []),
		...(pending > 0 ? [{
			id: 'applications',
			icon: ClipboardSignature,
			tone: 'normal' as const,
			title: t('seasonHub.tasks.applications', { count: pending }),
			text: t('seasonHub.tasks.applicationsText'),
			action: t('seasonHub.actions.settle'),
			to: viewPath(season.id, 'teams', 'registrations'),
		}] : []),
		...(running && games.length === 0 ? [{
			id: 'schedule',
			icon: FileSpreadsheet,
			tone: 'normal' as const,
			title: t('seasonHub.tasks.noGames'),
			text: t('seasonHub.tasks.noGamesText'),
			action: t('seasonHub.actions.import'),
			to: viewPath(season.id, 'games', 'import'),
		}] : []),
		...(running && undated.length > 0 ? [{
			id: 'undated',
			icon: CalendarDays,
			tone: 'normal' as const,
			title: t('seasonHub.tasks.undated', { count: undated.length }),
			text: names(sections.undated.map(text.round)),
			action: t('seasonHub.actions.set'),
			to: datesPath(season.id, sections.undated[0].round),
		}] : []),
		...(running && usesManagers && unmanaged.length > 0 ? [{
			id: 'managers',
			icon: UserPlus,
			tone: 'normal' as const,
			title: t('seasonHub.tasks.unmanaged', { count: unmanaged.length }),
			text: names(unmanaged.map(({ team }) => team.name)),
			action: t('seasonHub.actions.invite'),
			to: tabPath(season.id, 'teams'),
		}] : []),
	];

	const settingUp = season.status === SeasonStatus.DRAFT && !archived;
	const next = sections.upcoming
		.flatMap((group) => group.games)
		.filter((game) => game.status !== GameStatus.CANCELLED)
		.sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime())
		.slice(0, NEXT_GAMES);
	const sameRound = next.length > 0 && next[0].round != null && next.every((game) => game.round === next[0].round);
	const ranked = tables.filter((table) => table.standings.length > 0);

	return (
		<Shell tab="home" replace wide header={<HomeHeader />}>
			<div className="grid items-start gap-[22px] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-7">
				<div className="flex flex-col gap-[22px] lg:gap-7">
					{(tasks.length > 0 || running) && (
						<Section title={t('teamHub.home.waiting')} aside={tasks.length > 0 && t('teamHub.home.things', { count: tasks.length })}>
							{tasks.length > 0
								? <TaskList tasks={tasks} />
								: <p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamHub.home.allDone')}</p>}
						</Section>
					)}
					{archived ? (
						<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('seasonHub.home.archived')}</p>
					) : season.status === SeasonStatus.COMPLETED && (
						<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('seasonHub.home.completed')}</p>
					)}

					{settingUp && <SeasonChecklist />}

					{(next.length > 0 || running) && (
						<Section
							title={sameRound ? t('seasonHub.home.nextRound', { round: text.round({ round: next[0].round! }) }) : t('seasonHub.home.next')}
							aside={
								<Link to={tabPath(season.id, 'games')} className="font-bold text-[color:var(--team-text)]">{t('seasonHub.home.allGames')}</Link>
							}
						>
							{next.length > 0
								? <div className={rows}>{next.map((game) => <GameRow key={game.id} game={game} />)}</div>
								: <Empty>{t('seasonHub.home.noNext')}</Empty>}
						</Section>
					)}
				</div>

				<div className="flex flex-col gap-[22px] lg:gap-7">
					{ranked.length > 0 && (
						<div className="hidden lg:block">
							<Section
								title={t('seasonHub.nav.table')}
								aside={
									<Link to={tabPath(season.id, 'table')} className="font-bold text-[color:var(--team-text)]">{t('seasonHub.home.fullTable')}</Link>
								}
							>
								{ranked.map((table) => (
									<LeagueTable key={table.group?.id ?? 'all'} table={table} title={table.group?.name} sport={season.league?.sportType} compact />
								))}
							</Section>
						</div>
					)}
					<Section title={t('teamHub.home.quick')}>
						<div className="grid grid-cols-2 gap-2.5">
							{games.length > 0 && running && (
								<Link to={tabPath(season.id, 'games')} className={quickLink}>
									<ClipboardList className={quickIcon} aria-hidden />
									{t('seasonHub.quick.result')}
								</Link>
							)}
							{games.some(isPlayed) && !archived && (
								<Link to={viewPath(season.id, 'table', 'email')} className={quickLink}>
									<Mail className={quickIcon} aria-hidden />
									{t('seasonManagement.more.resultsEmail')}
								</Link>
							)}
							{games.length > 0 && !archived && season.status !== SeasonStatus.COMPLETED && (
								<Link to={tabPath(season.id, 'games')} className={quickLink}>
									<CalendarDays className={quickIcon} aria-hidden />
									{t('seasonHub.quick.date')}
								</Link>
							)}
							<Link to={seasonPath(season)} className={quickLink}>
								<Globe className={quickIcon} aria-hidden />
								{t('seasonHub.quick.publicPage')}
							</Link>
						</div>
					</Section>
				</div>
			</div>
		</Shell>
	);
}
