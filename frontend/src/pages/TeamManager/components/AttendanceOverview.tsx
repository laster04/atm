import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { teamEventApi } from '@/services/api';
import type { AttendanceOverview as Overview, MatchAttendance } from '@types';
import { APP_TIME_ZONE, getLocale } from '@/utils/date';
import PlayerLinksSheet from './PlayerLinksSheet';

interface AttendanceOverviewProps {
	teamId: string;
	teamName: string;
	accent: string;
}

/**
 * Players against the matches played: who came and who still owes for one.
 * Names stay put while the matches scroll sideways, starting at the latest one.
 * Tapping a debt marks it paid; tapping again takes that back.
 */
export default function AttendanceOverview({ teamId, teamName, accent }: AttendanceOverviewProps) {
	const { t, i18n } = useTranslation();
	const [data, setData] = useState<Overview | null>(null);
	const [error, setError] = useState('');
	const [sheet, setSheet] = useState(false);
	const scroller = useRef<HTMLDivElement>(null);

	const load = useCallback(() => {
		teamEventApi
			.getOverview(teamId)
			.then((res) => setData(res.data))
			.catch(() => setError(t('teamManagement.attendance.loadError')));
	}, [teamId, t]);
	useEffect(load, [load]);

	const matchCount = data?.matches.length ?? 0;
	useLayoutEffect(() => {
		if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
	}, [matchCount]);

	if (error) return <p role="alert" className="text-sm text-destructive-strong">{error}</p>;
	if (!data) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>;

	const { payments, matches, players } = data;
	const owed = players.reduce((sum, p) => sum + Object.values(p.matches).filter((cell) => cell === 'OWES').length, 0);
	const usesPayments = payments && players.some((p) => p.paymentType === 'PER_MATCH' || Object.values(p.matches).some((cell) => cell !== 'CAME'));

	const setCell = (playerId: string, matchId: string, cell: MatchAttendance) =>
		setData((prev) => prev && {
			...prev,
			players: prev.players.map((p) => (p.id === playerId ? { ...p, matches: { ...p.matches, [matchId]: cell } } : p)),
		});

	const togglePaid = async (playerId: string, matchId: string, before: MatchAttendance) => {
		const paid = before === 'OWES';
		setCell(playerId, matchId, paid ? 'PAID' : 'OWES');
		try {
			await teamEventApi.setPaid(matchId, playerId, paid);
		} catch {
			setCell(playerId, matchId, before);
			toast.error(t('teamManagement.attendance.payError'));
		}
	};

	const day = (startsAt: string) =>
		new Date(startsAt).toLocaleDateString(getLocale(i18n.language), { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric' });

	const dot = 'mx-auto flex size-[26px] items-center justify-center rounded-full text-[11.5px] font-bold';
	const mark = (cell: MatchAttendance | undefined) => {
		if (cell === 'OWES') return <span className={`${dot} bg-brand text-brand-ink`}>{t('teamManagement.attendance.owesMark')}</span>;
		if (cell === 'PAID') {
			return (
				<span className={`${dot} text-white`} style={{ backgroundColor: accent }}>
					<Check className="size-4" strokeWidth={3} aria-hidden />
				</span>
			);
		}
		if (cell === 'CAME') return <span className={dot} style={{ backgroundColor: accent }} />;
		return <span className="mx-auto block h-0.5 w-2.5 bg-slate-400" />;
	};

	const legend: { cell: MatchAttendance | undefined; label: string }[] = [
		{ cell: 'CAME', label: t('teamManagement.attendance.cell.CAME') },
		...(usesPayments
			? [
					{ cell: 'PAID' as const, label: t('teamManagement.attendance.cell.PAID') },
					{ cell: 'OWES' as const, label: t('teamManagement.attendance.cell.OWES') },
				]
			: []),
		{ cell: undefined, label: t('teamManagement.attendance.cell.MISSED') },
	];

	// Lines sit on the cells, not the rows: a row's border does not travel with a sticky cell.
	const cellBase = 'border-b border-border-subtle bg-card';
	const nameCell = `${cellBase} sticky left-0 z-[1] pl-4 pr-2 text-left`;
	const totalCell = `${cellBase} sticky right-0 z-[1] pl-1.5 pr-3 text-right text-[13.5px] font-semibold tabular-nums`;

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				{usesPayments ? (
					<h2 className="text-xl font-extrabold tracking-tight">
						{owed === 0 ? t('teamManagement.attendance.allPaid') : t('teamManagement.attendance.owed', { count: owed })}
					</h2>
				) : (
					<h2 className="text-xl font-extrabold tracking-tight">{t('teamManagement.attendance.title')}</h2>
				)}
				{players.length > 0 && (
					<button
						type="button"
						onClick={() => setSheet(true)}
						className="flex h-11 items-center gap-2 rounded-[10px] border border-border bg-card px-3.5 text-[13.5px] font-semibold"
					>
						<Link2 className="size-4" aria-hidden />
						{payments ? t('teamManagement.attendance.links.openWithPayments') : t('teamManagement.attendance.links.open')}
					</button>
				)}
			</div>

			{payments && !usesPayments && players.length > 0 && (
				<p className="text-[13.5px] leading-snug text-subtle-foreground">{t('teamManagement.attendance.setupPayments')}</p>
			)}

			{matches.length === 0 || players.length === 0 ? (
				<div className="rounded-xl border border-dashed border-border p-6 text-center">
					<p className="text-sm text-muted-foreground">
						{players.length === 0 ? t('teamManagement.events.emptyRoster') : t('teamManagement.attendance.noMatches')}
					</p>
				</div>
			) : (
				<>
					<ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-subtle-foreground">
						{legend.map(({ cell, label }) => (
							<li key={label} className="flex items-center gap-1.5">
								<span aria-hidden>{mark(cell)}</span>
								{label}
							</li>
						))}
					</ul>

					<div className="-mx-4 lg:mx-0">
						<div ref={scroller} className="overflow-x-auto border-y border-border bg-card lg:rounded-xl lg:border-x">
							<table className="w-full border-separate border-spacing-0">
								<caption className="sr-only">{t('teamManagement.attendance.title')}</caption>
								<thead>
									<tr className="text-xs text-subtle-foreground">
										<th scope="col" className={`${nameCell} h-11 font-semibold`}>{t('teamManagement.attendance.player')}</th>
										{matches.map((match) => (
											<th key={match.id} scope="col" className={`${cellBase} p-0 font-semibold`}>
												<Link
													to={`/team-management/${teamId}/event/${match.id}`}
													aria-label={`${day(match.startsAt)} ${match.title}`}
													title={match.title}
													className="flex h-11 min-w-[43px] items-center justify-center whitespace-nowrap px-1 underline decoration-slate-300 underline-offset-4"
												>
													{day(match.startsAt)}
												</Link>
											</th>
										))}
										<th scope="col" className={`${totalCell} !text-xs`}>{t('teamManagement.attendance.total')}</th>
									</tr>
								</thead>
								<tbody>
									{players.map((player) => (
										<tr key={player.id}>
											<th scope="row" className={`${nameCell} h-[45px] font-semibold`}>
												<span className="flex items-baseline gap-2 text-[13.5px]">
													{/* A phone needs the width for matches more than for numbers. */}
													<span className="hidden w-5 shrink-0 text-right font-medium tabular-nums text-subtle-foreground sm:inline">{player.number ?? ''}</span>
													<span className="max-w-[7.5rem] truncate sm:max-w-none">{player.name}</span>
												</span>
											</th>
											{matches.map((match) => {
												const cell = player.matches[match.id];
												const label = `${player.name}, ${day(match.startsAt)}: ${t(`teamManagement.attendance.cell.${cell ?? 'MISSED'}`)}`;
												return (
													<td key={match.id} className={`${cellBase} p-0`}>
														{cell === 'OWES' || cell === 'PAID' ? (
															<button
																type="button"
																aria-label={label}
																aria-pressed={cell === 'PAID'}
																onClick={() => void togglePaid(player.id, match.id, cell)}
																className="flex h-[45px] w-full items-center"
															>
																{mark(cell)}
															</button>
														) : (
															<span role="img" aria-label={label} className="flex h-[45px] items-center">{mark(cell)}</span>
														)}
													</td>
												);
											})}
											<td className={totalCell}>{Object.keys(player.matches).length}/{matches.length}</td>
										</tr>
									))}
								</tbody>
								<tfoot>
									<tr className="text-[13.5px] font-bold tabular-nums">
										<th scope="row" className="sticky left-0 z-[1] h-11 bg-secondary pl-4 text-left font-semibold">{t('teamManagement.attendance.came')}</th>
										{matches.map((match) => (
											<td key={match.id} className="bg-secondary text-center">
												{players.filter((player) => player.matches[match.id]).length}
											</td>
										))}
										<td className="sticky right-0 z-[1] bg-secondary" />
									</tr>
								</tfoot>
							</table>
						</div>
					</div>

					{usesPayments && <p className="text-[12.5px] text-subtle-foreground">{t('teamManagement.attendance.tapHint', { mark: t('teamManagement.attendance.owesMark') })}</p>}
				</>
			)}

			{sheet && (
				<PlayerLinksSheet
					teamId={teamId}
					teamName={teamName}
					accent={accent}
					players={players}
					payments={payments}
					title={payments ? t('teamManagement.attendance.links.openWithPayments') : t('teamManagement.attendance.links.open')}
					onPaymentType={(playerId, paymentType) =>
						setData((prev) => prev && { ...prev, players: prev.players.map((p) => (p.id === playerId ? { ...p, paymentType } : p)) })
					}
					onClose={() => {
						setSheet(false);
						// A match played today follows the new setting.
						load();
					}}
				/>
			)}
		</div>
	);
}
