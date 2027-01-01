import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Player, SportType, Team, TopScorer } from '@types';
import { EmptyState, HeadRow, Panel, TableShell, Td, Th } from '@/components/public';
import { playerPath } from '@/utils/addresses';
import { positionLabel } from '@/utils/playerPositions';
import { profileFor, rankColumn } from '@/utils/sportProfiles';

const SHOWN = 10;

interface RosterTableProps {
	topScorers: TopScorer[];
	players: Player[];
	team: Pick<Team, 'path'>;
	sport?: SportType;
}

/**
 * Everyone on the roster, not only the players who have scored: the statistics
 * are joined onto the squad list, so a player with no points still appears.
 */
export default function RosterTable({ topScorers, players, team, sport }: RosterTableProps) {
	const { t } = useTranslation();
	const [all, setAll] = useState(false);
	const profile = profileFor(sport);
	const rank = rankColumn(profile);
	const columns = rank.key === 'rankTotal' ? [...profile.stats, 'rankTotal' as const] : profile.stats;

	const statsByPlayer = new Map(topScorers.map((scorer) => [scorer.player.id, scorer]));
	const roster = [...players].sort((a, b) => {
		const pointsA = statsByPlayer.get(a.id)?.rankTotal ?? -1;
		const pointsB = statsByPlayer.get(b.id)?.rankTotal ?? -1;
		return pointsB - pointsA || (a.number ?? 999) - (b.number ?? 999);
	});
	const title = t('public.players.count', { count: roster.length });

	if (roster.length === 0) {
		return (
			<Panel title={t('public.players.title')}>
				<EmptyState title={t('teamDetail.noPlayers')} />
			</Panel>
		);
	}

	return (
		<Panel flush title={title}>
			<TableShell minWidth={0}>
				<thead>
					<HeadRow>
						<Th className="w-12 !px-1 text-center sm:w-16"><abbr title={t('teamDetail.playerTable.numberLong')} className="no-underline">{t('teamDetail.playerTable.number')}</abbr></Th>
						<Th className="!pl-1 text-left">{t('seasonDetail.playersStats.player')}</Th>
						{columns.map((key) => (
							<Th key={key} className={`w-9 !px-1 text-center last:w-12 last:!pr-4 sm:w-20 ${key === rank.key ? 'text-foreground' : ''}`}>
								<abbr title={t(`stats.long.${key}`)} className="no-underline">{t(`stats.short.${key}`)}</abbr>
							</Th>
						))}
					</HeadRow>
				</thead>
				<tbody>
					{roster.slice(0, all ? undefined : SHOWN).map((player) => {
						const stats = statsByPlayer.get(player.id);
						const position = positionLabel(t, player.position);
						return (
							<tr key={player.id} className="border-t border-border-subtle transition-colors hover:bg-muted/50">
								<Td className="!px-1 text-center font-bold text-subtle-foreground">{player.number ?? '–'}</Td>
								<Td className="!py-0 !pl-1 text-left">
									<Link to={playerPath(player, team)} className="flex min-h-11 flex-col justify-center hover:text-primary">
										<span className="text-[15px] font-semibold leading-tight">{player.name}</span>
										{position && <span className="text-xs text-subtle-foreground">{position}</span>}
									</Link>
								</Td>
								{columns.map((key) => (
									<Td key={key} className={`!px-1 !py-0 text-center tabular-nums last:!pr-4 ${key === rank.key ? 'text-base font-extrabold' : 'text-sm text-subtle-foreground'}`}>
										{stats?.[key] ?? 0}
									</Td>
								))}
							</tr>
						);
					})}
				</tbody>
			</TableShell>
			{!all && roster.length > SHOWN && (
				<div className="border-t border-border-subtle p-3">
					<button type="button" onClick={() => setAll(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-primary hover:bg-muted">
						{t('teamDetail.showAll', { count: roster.length })}
					</button>
				</div>
			)}
		</Panel>
	);
}
