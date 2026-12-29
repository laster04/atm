import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarPlus, ChevronDown, FileSpreadsheet, Trophy } from 'lucide-react';
import { card, Chips, DayTile, Empty, IconRow, rows, Section } from '@/components/manager/ui';
import { SeasonStatus, type Game } from '@types';
import { needOf, type RoundGroup } from '../seasonGames';
import { useSeason } from '../workspace';
import GameRow from './GameRow';
import { useGameText } from './gameText';
import Shell, { datesPath, TabHeader, viewPath } from './Shell';
import { roundsOf } from './util';

type Filter = 'all' | 'undated' | 'played';
const FILTERS: Filter[] = ['all', 'undated', 'played'];

/** Rounds written out in full; the later ones open on a press. */
const ROUNDS_OPEN = 2;

const link = 'font-bold text-[color:var(--team-text)]';

/** The season's games by what they need: a result first, then the rounds ahead, then a date. */
export default function GamesTab() {
	const { t } = useTranslation();
	const { season, games, claims, teams, sections, archived } = useSeason();
	const text = useGameText();
	const [open, setOpen] = useState<string[]>([]);

	// In the address, so coming back from a game lands on the same selection.
	const [params, setParams] = useSearchParams();
	const show = params.get('show') ?? 'all';
	const setShow = (next: string) =>
		setParams((prev) => {
			if (next === 'all') prev.delete('show');
			else prev.set('show', next);
			return prev;
		}, { replace: true });

	const rounds = roundsOf(games);
	const hasPlayoff = games.some((game) => game.playoffSeriesId);
	const round = show.startsWith('round-') ? show.slice(6) : '';
	const filter = FILTERS.find((id) => id === show) ?? 'all';
	const all = !round && filter === 'all';
	// Without any rounds "no round" says nothing.
	const single = rounds.length === 0 && !hasPlayoff;

	const { waiting, live, upcoming, undated, past } = sections;
	const undatedCount = undated.reduce((sum, group) => sum + group.games.length, 0);

	const list = (items: Game[], withDate = false) => (
		<div className={rows}>
			{items.map((game) => <GameRow key={game.id} game={game} withDate={withDate} />)}
		</div>
	);

	const ahead = upcoming.map((group, index) => {
		const title = text.roundTitle(group, single);
		if (index >= ROUNDS_OPEN && !open.includes(group.key)) {
			return (
				<button key={group.key} type="button" aria-expanded={false} onClick={() => setOpen((prev) => [...prev, group.key])} className={`${card} flex min-h-[52px] items-center gap-3 px-3.5 py-2.5 text-left`}>
					<span className="min-w-0 flex-1 text-base font-bold">{title}</span>
					<span className="shrink-0 text-sm text-subtle-foreground">{t('seasonManagement.games.fixtures', { count: group.games.length })}</span>
					<ChevronDown className="size-[18px] shrink-0 text-subtle-foreground" aria-hidden />
				</button>
			);
		}
		return (
			<Section key={group.key} title={title} aside={!archived && <Link to={datesPath(season.id, group.round)} className={link}>{t('seasonHub.games.changeDates')}</Link>}>
				{list(group.games)}
			</Section>
		);
	});

	const undatedRow = (group: RoundGroup) => (
		<Link key={group.key} to={datesPath(season.id, group.round)} className="flex items-center gap-3 px-3 py-[11px]">
			<DayTile date={null} />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="text-base font-bold">{text.round(group)}</span>
				<span className="text-sm text-subtle-foreground">{t('seasonManagement.games.fixtures', { count: group.games.length })}</span>
			</span>
			<span className={`shrink-0 text-sm ${link}`}>{t('seasonHub.games.setDates')}</span>
		</Link>
	);

	const roundGames = round && games
		.filter((game) => (round === 'playoff' ? game.playoffSeriesId : String(game.round) === round))
		.sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'));

	return (
		<Shell tab="games" replace header={<TabHeader title={t('seasonHub.nav.games')} />}>
			<div className="flex flex-col gap-[22px]">
				{games.length > 0 && (
					<div className="flex flex-wrap gap-2">
						<Chips
							label={t('seasonHub.games.filter')}
							options={[
								{ id: 'all', label: t('seasonHub.games.all') },
								{ id: 'undated', label: t('seasonHub.games.undated') },
								{ id: 'played', label: t('seasonHub.games.played') },
							]}
							value={round ? '' : filter}
							onChange={setShow}
						/>
						{(rounds.length > 1 || hasPlayoff) && (
							<select
								aria-label={t('seasonHub.games.round')}
								value={round}
								onChange={(e) => setShow(e.target.value ? `round-${e.target.value}` : 'all')}
								className={`h-11 rounded-full px-3.5 text-[14.5px] font-semibold ${round ? 'bg-foreground text-white' : 'border border-slate-300 bg-card'}`}
							>
								<option value="">{t('seasonHub.games.round')}</option>
								{rounds.map((n) => <option key={n} value={n}>{t('seasonManagement.games.round', { n })}</option>)}
								{hasPlayoff && <option value="playoff">{t('playoff.title')}</option>}
							</select>
						)}
					</div>
				)}

				{games.length === 0 && <Empty>{t(archived ? 'seasonHub.home.archived' : 'seasonHub.games.none')}</Empty>}

				{all && (
					<>
						{waiting.length > 0 && (
							<Section title={t('seasonHub.games.waiting')} aside={t('seasonManagement.games.fixtures', { count: waiting.length })}>
								<div className={rows}>
									{waiting.map(({ game, need }) => <GameRow key={game.id} game={game} need={need} />)}
								</div>
							</Section>
						)}
						{live.length > 0 && <Section title={t('seasonHub.games.live')}>{list(live)}</Section>}
						{ahead}
					</>
				)}

				{!round && filter !== 'played' && undated.length > 0 && (
					<Section title={t('seasonHub.games.undated')} aside={t('seasonManagement.games.fixtures', { count: undatedCount })}>
						<div className={rows}>{undated.map(undatedRow)}</div>
					</Section>
				)}
				{filter === 'undated' && !round && (undated.length > 0
					? undated.map((group) => <Section key={group.key} title={text.round(group)}>{list(group.games)}</Section>)
					: <Empty>{t('seasonHub.games.allDated')}</Empty>)}

				{all && past.length > 0 && (
					<button type="button" onClick={() => setShow('played')} className={`${card} flex min-h-[52px] items-center gap-3 px-3.5 py-2.5 text-left`}>
						<span className="flex-1 text-base font-bold">{t('seasonHub.games.pastTitle')}</span>
						<span className="text-sm text-subtle-foreground">{past.length}</span>
						<ChevronDown className="size-[18px] shrink-0 -rotate-90 text-subtle-foreground" aria-hidden />
					</button>
				)}
				{filter === 'played' && !round && (past.length > 0 ? list(past, true) : <Empty>{t('seasonHub.games.nonePlayed')}</Empty>)}

				{round && roundGames && (
					<Section
						title={round === 'playoff' ? t('playoff.title') : t('seasonManagement.games.round', { n: round })}
						aside={!archived && <Link to={datesPath(season.id, round === 'playoff' ? null : Number(round))} className={link}>{t('seasonHub.games.changeDates')}</Link>}
					>
						<div className={rows}>
							{roundGames.map((game) => (
								<GameRow key={game.id} game={game} need={needOf(game, claims, { unpaid: season.plan === 'UNPAID' }) ?? undefined} withDate />
							))}
						</div>
					</Section>
				)}

				{(all || games.length === 0) && !archived && (
					<Section title={t('seasonHub.games.schedule')}>
						<div className={rows}>
							{/* The server draws a schedule only before the season starts: it replaces every game. */}
							{season.status === SeasonStatus.DRAFT && (
								<IconRow
									icon={CalendarPlus}
									title={t('seasonManagement.more.generateSchedule')}
									text={t(teams.length < 2 ? 'seasonHub.games.needsTeams' : games.length > 0 ? 'seasonManagement.more.regenerateHint' : 'seasonManagement.more.generateHint')}
									to={teams.length < 2 ? undefined : viewPath(season.id, 'games', 'generate')}
								/>
							)}
							<IconRow
								icon={FileSpreadsheet}
								title={t('seasonManagement.more.importSchedule')}
								text={t('seasonManagement.more.importScheduleHint')}
								to={viewPath(season.id, 'games', 'import')}
							/>
							<IconRow
								icon={Trophy}
								title={t('playoff.title')}
								text={t(teams.length < 2 ? 'seasonHub.games.needsTeams' : 'seasonManagement.more.playoffHint')}
								to={teams.length < 2 ? undefined : viewPath(season.id, 'games', 'playoff')}
							/>
						</div>
					</Section>
				)}
			</div>
		</Shell>
	);
}
