import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BarChart3, Mail, Radio, Trophy } from 'lucide-react';
import { seasonApi } from '@/services/api';
import { GameStatus, type SeasonPlayoff } from '@types';
import SeasonPlayoffBracket from '@/components/playoff/SeasonPlayoffBracket';
import { card, IconRow, mainButton, rows, Section } from '@/components/manager/ui';
import { hasLiveGames } from '@/utils/liveTable';
import { useSeason } from '../workspace';
import LeagueTable from './LeagueTable';
import Shell, { TabHeader, tabPath, viewPath } from './Shell';
import { seasonPath } from '@/utils/addresses';

/** Who leads, what is still missing from it, and telling everyone. */
export default function TableTab() {
	const { t } = useTranslation();
	const { season, games, tables, sections, archived } = useSeason();
	const [playoff, setPlayoff] = useState<SeasonPlayoff | null>(null);
	/** Finished games no results email has mentioned yet; null until known. */
	const [unsent, setUnsent] = useState<number | null>(null);

	// The tables are re-read whenever a result changes; the bracket follows them.
	useEffect(() => {
		seasonApi.getPlayoff(season.id).then((res) => setPlayoff(res.data)).catch(() => setPlayoff(null));
	}, [season.id, tables]);

	useEffect(() => {
		if (games.length === 0) return;
		seasonApi.getUnsentGames(season.id).then((res) => setUnsent(res.data.games.length)).catch(() => setUnsent(null));
	}, [season.id, games]);

	// Play-off games never count in the table, and a cancelled one is not coming.
	const counted = games.filter((game) => !game.playoffSeriesId && game.status !== GameStatus.CANCELLED);
	const settled = counted.filter((game) => game.confirmedAt).length;
	const missing = sections.waiting.length;

	const standings = tables.flatMap((table) => table.standings);
	// A single unnamed table is an undivided season: it needs no heading.
	const divided = tables.length > 1 || tables.some((table) => table.group !== null);

	return (
		<Shell tab="table" replace header={<TabHeader title={t('seasonHub.nav.table')} />}>
			<div className="flex flex-col gap-[22px]">
				<Section title={settled > 0 ? t('seasonHub.table.after', { settled, count: counted.length }) : t('seasonHub.table.beforeStart')}>
					{/* The table itself stays the official one. What is being played is shown
					    as the move it would cause, not by quietly reordering the rows. */}
					{hasLiveGames(standings) && (
						<p className="flex items-start gap-2 text-sm text-subtle-foreground">
							<Radio className="mt-0.5 size-4 shrink-0 text-destructive-strong" aria-hidden />
							{t('seasonManagement.table.liveHint')}
						</p>
					)}
					{standings.length === 0 ? (
						<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t(archived ? 'seasonHub.home.archived' : 'seasonHub.table.noTeams')}</p>
					) : tables.map((table) => (
						<LeagueTable
							key={table.group?.id ?? 'all'}
							table={table}
							title={divided ? table.group?.name ?? t('seasonManagement.table.unplaced') : undefined}
							sport={season.league?.sportType}
						/>
					))}
					{settled === 0 && standings.length > 0 && <p className="text-sm text-subtle-foreground">{t('seasonManagement.table.empty')}</p>}
					{missing > 0 && (
						<Link to={tabPath(season.id, 'games')} className="flex min-h-12 items-center gap-2.5 rounded-xl bg-warning-soft px-3.5 py-2 font-semibold text-warning-strong">
							<span className="flex-1">{t('seasonHub.table.missing', { count: missing })}</span>
							<b>{t('seasonHub.table.fill')}</b>
						</Link>
					)}
				</Section>

				{playoff && (
					<Section title={t('playoff.title')}>
						<div className={`${card} overflow-hidden`}><SeasonPlayoffBracket playoff={playoff} /></div>
					</Section>
				)}

				{games.length > 0 && !archived && (
					<Section title={t('seasonHub.table.tellOthers')}>
						<div className={`${card} flex flex-col gap-3 p-3.5`}>
							<div>
								{unsent !== null && <p className="font-bold">{unsent > 0 ? t('seasonHub.table.unsent', { count: unsent }) : t('seasonHub.table.allSent')}</p>}
								<p className="text-sm text-subtle-foreground">{t('seasonHub.table.emailHint')}</p>
							</div>
							<Link to={viewPath(season.id, 'table', 'email')} className={mainButton}>
								<Mail className="size-[19px]" aria-hidden />
								{t(unsent === 0 ? 'seasonHub.table.openEmail' : 'seasonHub.table.pickAndSend')}
							</Link>
						</div>
					</Section>
				)}

				<Section title={t('seasonHub.table.rules')}>
					<div className={rows}>
						<IconRow
							icon={Trophy}
							title={t('seasonManagement.more.scoring')}
							text={season.scoring
								? t('seasonManagement.more.scoringCustom', { win: season.scoring.winPoints, draw: season.scoring.drawPoints })
								: t('seasonManagement.more.scoringInherited')}
							to={archived ? undefined : viewPath(season.id, 'table', 'scoring')}
						/>
						<IconRow
							icon={BarChart3}
							title={t('seasonManagement.result.openPlayerStats')}
							text={t('seasonHub.table.playersHint')}
							to={`${seasonPath(season)}?tab=players`}
						/>
					</div>
				</Section>
			</div>
		</Shell>
	);
}
