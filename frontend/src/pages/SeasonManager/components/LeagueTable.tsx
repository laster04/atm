import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { SportType, type GroupTable, type Standing } from '@types';
import { card } from '@/components/manager/ui';
import { liveTone } from '@/utils/liveTable';
import { volleyballSplit } from '@/utils/volleyballTable';

/** The standings of one division, or of the whole season when it has none. */
export default function LeagueTable({ table, title, sport, compact }: {
	table: GroupTable;
	/** The division's name; an undivided season needs none. */
	title?: string;
	sport?: SportType;
	/** Beside something else, with no room for the games played. */
	compact?: boolean;
}) {
	const { t } = useTranslation();
	const volleyball = sport === SportType.VOLLEYBALL;
	const cell = 'border-b border-border px-1.5 text-center text-sm tabular-nums';
	const played = compact ? 'hidden' : volleyball ? '' : 'hidden sm:table-cell';
	const head = (label: string, name: string, className = '') => (
		<th scope="col" className={`${cell} h-9 whitespace-nowrap text-[13px] font-semibold text-subtle-foreground ${className}`}>
			<abbr title={name} className="no-underline">{label}</abbr>
		</th>
	);

	const row = (standing: Standing) => {
		const tone = liveTone(standing);
		const Arrow = tone.direction === 1 ? ArrowUp : ArrowDown;
		return (
			<tr key={standing.team.id} className="[&:last-child>*]:border-b-0" style={tone.background ? { backgroundColor: tone.background } : undefined}>
				<td className={`${cell} text-subtle-foreground`}>
					{standing.rank}
					{tone.direction !== 0 && (
						<span
							className={`flex items-center justify-center text-[11px] font-bold ${tone.direction === 1 ? 'text-success-strong' : 'text-destructive-strong'}`}
							title={t(`seasonManagement.table.${tone.direction === 1 ? 'wouldClimb' : 'wouldDrop'}`, { places: tone.places, rank: standing.live?.rank })}
						>
							<Arrow className="size-3" aria-hidden />
							{tone.places}
						</span>
					)}
				</td>
				<th scope="row" className={`${cell} h-[50px] w-full py-1.5 !text-left text-[15px] font-bold leading-tight`}>
					<span className="flex items-center gap-2">
						<span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: standing.team.primaryColor || '#cbd5e1' }} aria-hidden />
						<span className="min-w-0">
							{standing.team.name}
							{(tone.inPlay || tone.awaiting) && (
								<span
									className={`ml-1.5 inline-block rounded-full px-1.5 align-middle text-[11px] font-bold leading-[18px] ${tone.inPlay ? 'bg-destructive-strong text-white' : 'bg-warning-soft text-warning-strong'}`}
									title={t(`seasonManagement.table.${tone.inPlay ? 'playingNow' : 'awaitingConfirmation'}`)}
								>
									{t(`seasonManagement.table.${tone.inPlay ? 'liveTag' : 'pendingTag'}`)}
								</span>
							)}
							{volleyball && !compact && (
								<span className="block text-[13px] font-normal tabular-nums text-subtle-foreground">
									{t('seasonHub.table.volleyballRecord', { ...volleyballSplit(standing) })}
								</span>
							)}
						</span>
					</span>
				</th>
				<td className={`${cell} ${played}`}>{standing.played}</td>
				{!volleyball && <td className={`${cell} whitespace-nowrap`}>{standing.wins}-{standing.draws}-{standing.losses}</td>}
				<td className={`${cell} whitespace-nowrap`}>{standing.goalsFor}:{standing.goalsAgainst}</td>
				<td className={`${cell} text-[17px] font-extrabold`}>
					{standing.points}
					{standing.live && standing.live.points !== standing.points && (
						<span className="block text-[11px] font-semibold leading-none text-subtle-foreground">{standing.live.points}</span>
					)}
				</td>
			</tr>
		);
	};

	return (
		<div className={`${card} overflow-x-auto`}>
			<table className="w-full border-separate border-spacing-0 [&_tr>:first-child]:pl-3 [&_tr>:last-child]:pr-3">
				{title && <caption className="px-3.5 pt-3 text-left text-base font-bold">{title}</caption>}
				<thead>
					<tr>
						{head('#', t('seasonHub.table.rank'))}
						{head(t('seasonManagement.table.team'), t('seasonManagement.table.team'), '!text-left')}
						{head(t('seasonManagement.table.played'), t('seasonHub.table.played'), played)}
						{!volleyball && head(t('seasonHub.table.recordShort'), t('seasonHub.table.record'))}
						{head(t(volleyball ? 'seasonHub.table.sets' : 'seasonHub.table.score'), t(volleyball ? 'seasonHub.table.sets' : 'seasonHub.table.score'))}
						{head(t('seasonManagement.table.points'), t('seasonHub.table.points'))}
					</tr>
				</thead>
				<tbody>{table.standings.map(row)}</tbody>
			</table>
		</div>
	);
}
