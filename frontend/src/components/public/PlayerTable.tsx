import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { playerPath, teamPath } from '@/utils/addresses';
import { profileFor, rankColumn } from '@/utils/sportProfiles';
import type { SportType, TopScorer } from '@types';
import Panel from './Panel';
import TeamCrest from './TeamCrest';
import { HeadRow, TableShell, Td, Th } from './table';

interface PlayerTableProps {
	title: string;
	rows: TopScorer[];
	sport?: SportType;
	/** Only the ranked numbers, and the team always under the name. */
	compact?: boolean;
	/** False when the list is not in order of points: no places then. */
	ranked?: boolean;
	action?: React.ReactNode;
	/** Shows the button under the table that brings more rows. */
	onMore?: () => void;
	busy?: boolean;
}

/** Players and their numbers. On a phone the team stands under the name, so every number fits. */
export default function PlayerTable({ title, rows, sport, compact = false, ranked = true, action, onMore, busy }: PlayerTableProps) {
	const { t } = useTranslation();
	const profile = profileFor(sport);
	const rank = rankColumn(profile);
	// The ranked number is bold; hockey adds a points column of its own for it.
	const columns = (rank.key === 'rankTotal' ? [...profile.stats, 'rankTotal' as const] : profile.stats)
		.filter((key) => !compact || key === rank.key || profile.rankBy.includes(key as never));
	const wide = compact ? 'hidden' : 'hidden sm:table-cell';
	const narrow = compact ? '' : 'sm:hidden';

	return (
		<Panel flush title={title} action={action}>
			<TableShell minWidth={0}>
				<thead>
					<HeadRow>
						{ranked && <Th className="w-10 !px-1 text-center sm:w-14">{t('seasonDetail.playersStats.rank')}</Th>}
						<Th className={`text-left ${ranked ? '!pl-1' : '!pl-4 sm:!pl-5'}`}>{t('seasonDetail.playersStats.player')}</Th>
						<Th className={`text-left ${wide}`}>{t('seasonDetail.playersStats.team')}</Th>
						<Th className={`text-center ${wide}`}>{t('seasonDetail.playersStats.gamesPlayed')}</Th>
						{columns.map((key) => (
							<Th key={key} className={`w-9 !px-1 text-center last:w-12 last:!pr-4 sm:w-16 ${key === rank.key ? 'text-foreground' : ''}`}>
								<abbr title={t(`stats.long.${key}`)} className="no-underline">{t(`stats.short.${key}`)}</abbr>
							</Th>
						))}
					</HeadRow>
				</thead>
				<tbody>
					{rows.map((row, index) => {
						const { player } = row;
						return (
							<tr key={player.id} className="border-t border-border-subtle transition-colors hover:bg-muted/50">
								{ranked && <Td className="!px-1 text-center font-bold">{index + 1}.</Td>}
								<Td className={`!py-1 text-left ${ranked ? '!pl-1' : '!pl-4 sm:!pl-5'}`}>
									<Link to={playerPath(player, player.team)} className="group flex min-h-11 items-center gap-2.5">
										{player.team && <span className={narrow}><TeamCrest team={player.team} size={24} /></span>}
										<span className="flex min-w-0 flex-col">
											<span className="text-[15px] font-semibold leading-tight group-hover:text-primary">{player.name}</span>
											<span className={`text-xs text-subtle-foreground ${narrow}`}>{player.team?.name}</span>
										</span>
										{player.number != null && <span className={`text-xs text-muted-foreground ${wide.replace('table-cell', 'inline')}`}>#{player.number}</span>}
									</Link>
								</Td>
								<Td className={`text-left ${wide}`}>
									{player.team && (
										<Link to={teamPath(player.team)} className="flex items-center gap-2.5 text-subtle-foreground hover:text-foreground">
											<TeamCrest team={player.team} size={24} />
											<span>{player.team.name}</span>
										</Link>
									)}
								</Td>
								<Td className={`text-center ${wide}`}>{row.gamesPlayed}</Td>
								{columns.map((key) => (
									<Td key={key} className={`!px-1 text-center tabular-nums last:!pr-4 ${key === rank.key ? 'text-base font-extrabold' : 'text-sm text-subtle-foreground'}`}>
										{row[key] ?? 0}
									</Td>
								))}
							</tr>
						);
					})}
				</tbody>
			</TableShell>
			{onMore && (
				<div className="border-t border-border-subtle p-4">
					<button type="button" onClick={onMore} disabled={busy} className="h-11 rounded-xl border border-border px-4 text-[15px] font-semibold hover:bg-muted disabled:opacity-60">
						{t(busy ? 'common.loading' : 'public.loadMore')}
					</button>
				</div>
			)}
		</Panel>
	);
}
