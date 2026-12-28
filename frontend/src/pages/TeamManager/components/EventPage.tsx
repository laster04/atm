import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { teamEventApi } from '@/services/api';
import { useGoBack } from '@/hooks';
import { AttendanceStatus, type TeamEventDetail, type TeamEventPlayer } from '@types';
import { formatGameDateTime, zonedDayKey } from '@/utils/date';
import AnswerButtons from './AnswerButtons';
import PlayerLinksSheet from './PlayerLinksSheet';

/** The answers in reading order, with the colour each has in the bar and its key. */
const GROUPS = [
	{ status: AttendanceStatus.ATTENDING, key: 'coming' },
	{ status: AttendanceStatus.MAYBE, key: 'maybe', fill: '#FFC629', ink: '#252525' },
	{ status: AttendanceStatus.NO_RESPONSE, key: 'silent', fill: '#ffffff', ink: '#334155', outlined: true },
	{ status: AttendanceStatus.NOT_ATTENDING, key: 'notComing', fill: '#CBD5E1', ink: '#334155' },
] as const;

type Sheet = 'remind' | 'all';

/**
 * One event, opened from the team's calendar. For a match the money comes
 * first - it is the list a manager holds at the rink, collecting - and who is
 * coming follows. Other events have only the second part.
 */
export default function EventPage() {
	const { id: teamId = '', eventId = '' } = useParams<{ id: string; eventId: string }>();
	const { t, i18n } = useTranslation();
	const goBack = useGoBack(`/team-management/${teamId}?tab=events`);

	const [event, setEvent] = useState<TeamEventDetail | null>(null);
	const [failed, setFailed] = useState(false);
	// Who had paid when the page opened. The unpaid stand first, and a row must
	// not jump away from under the finger that just ticked it.
	const [paidAtOpen, setPaidAtOpen] = useState<Set<string>>(new Set());
	const [editing, setEditing] = useState(false);
	const [sheet, setSheet] = useState<Sheet | null>(null);
	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);

	const load = useCallback(
		() =>
			teamEventApi
				.getById(eventId)
				.then((res) => {
					setEvent(res.data);
					setPaidAtOpen(new Set(res.data.players.filter((p) => p.paid).map((p) => p.id)));
				})
				.catch(() => setFailed(true)),
		[eventId]
	);
	useEffect(() => { void load(); }, [load]);

	if (failed || !event) {
		return (
			<div className="flex min-h-screen flex-col items-center justify-center gap-4 text-sm text-muted-foreground">
				{failed ? t('teamManagement.attendance.eventError') : t('common.loading')}
				{failed && (
					<button type="button" onClick={goBack} className="h-11 rounded-[10px] border border-border bg-card px-4 font-semibold text-foreground">
						{t('common.back')}
					</button>
				)}
			</div>
		);
	}

	const accent = event.team.primaryColor || '#003E7E';
	const past = new Date(event.startsAt).getTime() <= Date.now();
	const by = (status: AttendanceStatus) => event.players.filter((p) => p.status === status);
	const coming = by(AttendanceStatus.ATTENDING);
	const silent = by(AttendanceStatus.NO_RESPONSE);

	// Someone who paid and then did not come still belongs here: the money was taken.
	const payers = event.players
		.filter((p) => p.paid || (p.perMatch && p.status === AttendanceStatus.ATTENDING))
		.sort((a, b) => Number(paidAtOpen.has(a.id)) - Number(paidAtOpen.has(b.id)));
	const paidCount = payers.filter((p) => p.paid).length;
	const longTerm = coming.filter((p) => !p.paid && !p.perMatch && p.paymentType === 'LONG_TERM').length;
	// Setting it changes today's and later matches only, so older ones don't ask.
	const settable = zonedDayKey(new Date(event.startsAt)) >= zonedDayKey(new Date());
	const unset = settable ? coming.filter((p) => !p.paid && !p.perMatch && !p.paymentType).length : 0;

	const patch = (playerId: string, changes: Partial<TeamEventPlayer>) =>
		setEvent((prev) => prev && {
			...prev,
			players: prev.players.map((p) => (p.id === playerId ? { ...p, ...changes } : p)),
		});

	const togglePaid = async (player: TeamEventPlayer) => {
		const paid = !player.paid;
		patch(player.id, { paid });
		try {
			await teamEventApi.setPaid(event.id, player.id, paid);
		} catch {
			patch(player.id, { paid: !paid });
			toast.error(t('teamManagement.attendance.payError'));
		}
	};

	const answer = async (player: TeamEventPlayer, status: AttendanceStatus) => {
		if (player.status === status) return;
		patch(player.id, { status });
		try {
			// The note goes along: an answer sent without one would clear it.
			await teamEventApi.setAttendance(event.id, player.id, status, player.note);
		} catch {
			patch(player.id, { status: player.status });
			toast.error(t('teamManagement.events.answerError'));
		}
	};

	// The payments sit above the answers and follow from them, so they step aside
	// while answers change - rows would move under the finger - and come back fresh.
	const toggleEditing = async () => {
		if (editing) await load();
		setEditing(!editing);
		window.scrollTo(0, 0);
	};

	const remove = async () => {
		setDeleting(true);
		try {
			await teamEventApi.delete(event.id);
			goBack();
		} catch {
			toast.error(t('teamManagement.events.deleteError'));
			setDeleting(false);
		}
	};

	const payerWord = (player: TeamEventPlayer) => {
		if (player.paid) {
			return player.status === AttendanceStatus.ATTENDING
				? t('teamManagement.attendance.paid')
				: t('teamManagement.attendance.paidNotComing');
		}
		return past ? t('teamManagement.attendance.owes') : t('teamManagement.attendance.unpaid');
	};

	return (
		<div className="flex min-h-screen flex-col bg-background">
			<header className="tm-team-header sticky top-0 z-10 text-white shadow-md" style={{ backgroundColor: accent }}>
				<div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
					<button type="button" onClick={goBack} aria-label={t('common.back')} className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-lg">
						<ArrowLeft className="size-5" aria-hidden />
					</button>
					<div className="min-w-0 flex-1">
						<h1 className="truncate text-lg font-bold">{event.title}</h1>
						<p className="truncate text-sm text-white/85">
							{[formatGameDateTime(event.startsAt, i18n.language), event.location].filter(Boolean).join(' · ')}
						</p>
					</div>
				</div>
			</header>

			{event.payments && !editing && (
				<section className="border-b border-border bg-card">
					<div className="mx-auto flex max-w-2xl flex-col gap-3.5 px-4 pb-2 pt-5">
						<div className="flex flex-col gap-1">
							<h2 className="text-[26px] font-extrabold leading-8 tracking-tight">
								{payers.length === 0
									? t('teamManagement.attendance.nobodyPays')
									: t('teamManagement.attendance.paidOf', { paid: paidCount, count: payers.length })}
							</h2>
							{longTerm > 0 && (
								<p className="text-sm text-subtle-foreground">{t('teamManagement.attendance.longTermCount', { count: longTerm })}</p>
							)}
							{unset > 0 && (
								<p className="text-sm text-subtle-foreground">
									{t('teamManagement.attendance.unsetCount', { count: unset })}{' '}
									<button type="button" onClick={() => setSheet('all')} className="min-h-6 font-semibold text-foreground underline underline-offset-2">
										{t('teamManagement.attendance.setTypes')}
									</button>
								</p>
							)}
						</div>
						{payers.length > 0 && (
							<>
								<div className="flex h-2.5 overflow-hidden rounded-full bg-border" aria-hidden>
									<div className="bg-success-strong transition-[width]" style={{ width: `${(paidCount / payers.length) * 100}%` }} />
								</div>
								<div className="flex flex-col divide-y divide-border-subtle">
									{payers.map((player) => (
										<button
											key={player.id}
											type="button"
											aria-pressed={!!player.paid}
											onClick={() => void togglePaid(player)}
											className="flex min-h-16 items-center gap-3.5 text-left"
										>
											<span
												className={`flex size-[34px] shrink-0 items-center justify-center rounded-[10px] border-2 text-white ${
													player.paid ? 'border-success-strong bg-success-strong' : 'border-slate-400'
												}`}
											>
												{player.paid && <Check className="size-5" strokeWidth={3} aria-hidden />}
											</span>
											<span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{player.name}</span>
											<span className={`shrink-0 text-sm font-semibold ${player.paid ? 'text-success-strong' : 'text-warning-strong'}`}>
												{payerWord(player)}
											</span>
										</button>
									))}
								</div>
							</>
						)}
					</div>
				</section>
			)}

			<main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-5">
				{event.description && <p className="whitespace-pre-line text-sm text-subtle-foreground">{event.description}</p>}

				<div className="flex items-center justify-between gap-3">
					<h2 className="text-[17px] font-bold">
						{past ? t('teamManagement.attendance.whoCame') : t('teamManagement.attendance.whoComes')}
					</h2>
					{event.players.length > 0 && (
						<button
							type="button"
							aria-pressed={editing}
							onClick={() => void toggleEditing()}
							className="h-11 rounded-[10px] border border-border bg-card px-3.5 text-[13.5px] font-semibold"
						>
							{editing ? t('teamManagement.attendance.doneEditing') : t('teamManagement.attendance.editAnswers')}
						</button>
					)}
				</div>

				{event.players.length === 0 ? (
					<p className="text-sm text-muted-foreground">{t('teamManagement.events.emptyRoster')}</p>
				) : (
					<>
						<div className="flex h-10 gap-[3px] overflow-hidden rounded-[10px] text-[15px] font-bold tabular-nums" aria-hidden>
							{GROUPS.map((group) => {
								const count = by(group.status).length;
								if (count === 0) return null;
								return (
									<div
										key={group.key}
										className="flex min-w-8 items-center justify-center"
										style={{
											flexGrow: count,
											flexBasis: 0,
											backgroundColor: 'fill' in group ? group.fill : accent,
											color: 'ink' in group ? group.ink : '#ffffff',
											boxShadow: 'outlined' in group ? 'inset 0 0 0 1.5px #94A3B8' : undefined,
										}}
									>
										{count}
									</div>
								);
							})}
						</div>

						{editing ? (
							<div className="tm-rows-card">
								{event.players.map((player) => (
									<div key={player.id} className="flex items-center gap-2 px-3 py-2">
										<span className="min-w-0 flex-1 truncate text-[14.5px] font-medium">
											{player.number != null ? `#${player.number} ` : ''}
											{player.name}
										</span>
										<AnswerButtons name={player.name} value={player.status} onChange={(status) => void answer(player, status)} />
									</div>
								))}
							</div>
						) : (
							<dl className="flex flex-col gap-3.5 text-[14.5px] leading-snug">
								{GROUPS.map((group) => {
									const members = by(group.status);
									if (members.length === 0) return null;
									return (
										<div key={group.key} className="grid grid-cols-[12px_minmax(0,1fr)] gap-x-2.5 gap-y-0.5">
											<span
												className="mt-1 size-3 rounded"
												style={{
													backgroundColor: 'fill' in group ? group.fill : accent,
													boxShadow: 'outlined' in group ? 'inset 0 0 0 1.5px #94A3B8' : undefined,
												}}
												aria-hidden
											/>
											<dt className="font-semibold">
												{t(`teamManagement.attendance.group.${past ? 'past' : 'future'}.${group.key}`)} · {members.length}
											</dt>
											<dd className="col-start-2 text-subtle-foreground">
												{members.map((p) => (p.note ? `${p.name} (${p.note})` : p.name)).join(', ')}
											</dd>
										</div>
									);
								})}
							</dl>
						)}
					</>
				)}

				{!past && (
					<div className="mt-auto flex flex-col gap-2 pt-4">
						{silent.length > 0 && (
							<button
								type="button"
								onClick={() => setSheet('remind')}
								className="flex h-[52px] items-center justify-center gap-2 rounded-xl text-[15.5px] font-bold text-white"
								style={{ backgroundColor: accent }}
							>
								<Send className="size-[18px]" aria-hidden />
								{t('teamManagement.attendance.remind', { count: silent.length })}
							</button>
						)}
						{confirming ? (
							<div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5">
								<p className="text-sm">{t('teamManagement.attendance.deleteHint')}</p>
								<div className="flex gap-2">
									<button type="button" onClick={() => setConfirming(false)} className="h-11 flex-1 rounded-[10px] border border-border text-sm font-semibold">
										{t('common.cancel')}
									</button>
									<button
										type="button"
										disabled={deleting}
										onClick={() => void remove()}
										className="h-11 flex-1 rounded-[10px] bg-destructive-strong text-sm font-semibold text-white disabled:opacity-60"
									>
										{t('teamManagement.events.delete')}
									</button>
								</div>
							</div>
						) : (
							<button
								type="button"
								onClick={() => setConfirming(true)}
								className="flex h-11 items-center justify-center gap-2 text-sm font-semibold text-destructive-strong"
							>
								<Trash2 className="size-4" aria-hidden />
								{t('teamManagement.events.delete')}
							</button>
						)}
					</div>
				)}
			</main>

			{sheet && (
				<PlayerLinksSheet
					teamId={event.teamId}
					teamName={event.team.name}
					accent={accent}
					players={sheet === 'remind' ? silent : event.players}
					payments={event.payments && sheet === 'all'}
					title={sheet === 'remind'
						? t('teamManagement.attendance.links.remindTitle')
						: t('teamManagement.attendance.links.openWithPayments')}
					remindAbout={sheet === 'remind'
						? `${event.title} (${formatGameDateTime(event.startsAt, i18n.language)})`
						: undefined}
					onPaymentType={(playerId, paymentType) => patch(playerId, { paymentType })}
					onClose={() => {
						setSheet(null);
						// Answers may have come in, and a new way of paying changes who is listed.
						void load();
					}}
				/>
			)}
		</div>
	);
}
