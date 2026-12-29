import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { teamEventApi } from '@/services/api';
import { AttendanceStatus, type TeamEventDetail, type TeamEventPlayer } from '@types';
import { zonedDayKey } from '@/utils/date';
import PlayerLinksSheet from './PlayerLinksSheet';
import { card, PaidButton, rows, Section } from './ui';

/** Who pays for this one match and who already has: the list held at the rink, collecting. */
export default function MatchPayments({ title, event, past, setEvent, reload }: {
	title: string;
	event: TeamEventDetail;
	past: boolean;
	setEvent: (change: (prev: TeamEventDetail | null) => TeamEventDetail | null) => void;
	reload: () => void;
}) {
	const { t } = useTranslation();
	const [sheet, setSheet] = useState(false);
	const [showPaid, setShowPaid] = useState(false);
	// Who had paid when the page opened. They are folded away, and a row must not
	// go there from under the finger that just ticked it.
	const [paidBefore, setPaidBefore] = useState<string[]>([]);
	useEffect(() => {
		setPaidBefore(event.players.filter((p) => p.paid).map((p) => p.id));
		// eslint-disable-next-line react-hooks/exhaustive-deps -- once per event, not on every tick
	}, [event.id]);

	const coming = event.players.filter((p) => p.status === AttendanceStatus.ATTENDING);
	// Someone who paid and then did not come still belongs here: the money was taken.
	const payers = event.players.filter((p) => p.paid || (p.perMatch && p.status === AttendanceStatus.ATTENDING));
	const open = payers.filter((p) => !paidBefore.includes(p.id));
	const done = payers.filter((p) => paidBefore.includes(p.id));
	const longTerm = coming.filter((p) => !p.paid && !p.perMatch && p.paymentType === 'LONG_TERM').length;
	// Setting it changes today's and later matches only, so older ones don't ask.
	const settable = zonedDayKey(event.startsAt) >= zonedDayKey(new Date());
	const unset = settable ? coming.filter((p) => !p.paid && !p.perMatch && !p.paymentType).length : 0;

	const patch = (playerId: string, paid: boolean) =>
		setEvent((prev) => prev && { ...prev, players: prev.players.map((p) => (p.id === playerId ? { ...p, paid } : p)) });

	const toggle = async (player: TeamEventPlayer) => {
		const paid = !player.paid;
		patch(player.id, paid);
		try {
			await teamEventApi.setPaid(event.id, player.id, paid);
		} catch {
			patch(player.id, !paid);
			toast.error(t('teamManagement.attendance.payError'));
		}
	};

	const list = (players: TeamEventPlayer[]) => players.map((player) => (
		<div key={player.id} className="flex min-h-[60px] items-center gap-2.5 px-3 py-2">
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate font-semibold">{player.name}</span>
				{player.paid && player.status !== AttendanceStatus.ATTENDING && (
					<span className="text-sm text-subtle-foreground">{t(past ? 'teamHub.payments.didNotCome' : 'teamHub.payments.notComing')}</span>
				)}
			</span>
			<PaidButton name={player.name} paid={!!player.paid} onToggle={() => void toggle(player)} />
		</div>
	));

	return (
		<Section
			title={title}
			aside={payers.length > 0 && t('teamHub.payments.paidOf', { paid: payers.filter((p) => p.paid).length, count: payers.length })}
		>
			{payers.length === 0 && <p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamManagement.attendance.nobodyPays')}</p>}
			{payers.length > 0 && open.length === 0 && (
				<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamManagement.attendance.allPaid')}</p>
			)}
			{open.length > 0 && <div className={rows}>{list(open)}</div>}
			{done.length > 0 && (
				<div className={rows}>
					<button
						type="button"
						aria-expanded={showPaid}
						onClick={() => setShowPaid(!showPaid)}
						className="flex min-h-[52px] w-full items-center gap-2 px-3 text-left font-bold text-[color:var(--team-text)]"
					>
						<span className="flex-1">{t('teamHub.payments.alreadyPaid', { count: done.length })}</span>
						<ChevronDown className={`size-[18px] ${showPaid ? 'rotate-180' : ''}`} aria-hidden />
					</button>
					{showPaid && list(done)}
				</div>
			)}
			{longTerm > 0 && <p className="text-sm text-subtle-foreground">{t('teamManagement.attendance.longTermCount', { count: longTerm })}</p>}
			{unset > 0 && (
				<p className="text-sm text-subtle-foreground">
					{t('teamManagement.attendance.unsetCount', { count: unset })}{' '}
					<button type="button" onClick={() => setSheet(true)} className="min-h-6 font-bold text-[color:var(--team-text)]">
						{t('teamManagement.attendance.setTypes')}
					</button>
				</p>
			)}
			{sheet && (
				<PlayerLinksSheet
					players={event.players}
					payments
					title={t('teamHub.payments.how')}
					onPaymentType={(playerId, paymentType) =>
						setEvent((prev) => prev && { ...prev, players: prev.players.map((p) => (p.id === playerId ? { ...p, paymentType } : p)) })}
					onClose={() => { setSheet(false); reload(); }}
				/>
			)}
		</Section>
	);
}
