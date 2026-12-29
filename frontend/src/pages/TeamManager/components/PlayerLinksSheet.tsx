import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, MessageCircle, RotateCcw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { teamEventApi } from '@/services/api';
import type { AttendanceLink, PlayerPaymentType } from '@types';
import { formatDateShort } from '@/utils/date';
import { useWorkspace } from '../workspace';
import { FullSheet } from './ui';

export interface LinkPlayer {
	id: string;
	name: string;
	number?: number | null;
	paymentType?: PlayerPaymentType | null;
}

interface PlayerLinksSheetProps {
	players: LinkPlayer[];
	/** Whether the viewer sets how players pay: the team's own manager. */
	payments: boolean;
	title: string;
	/** The event to ask about, when the links go out as a reminder. */
	remindAbout?: string;
	onPaymentType?: (playerId: string, paymentType: PlayerPaymentType) => void;
	onClose: () => void;
}

const PAYMENT_TYPES: PlayerPaymentType[] = ['PER_MATCH', 'LONG_TERM'];

/**
 * Every player's personal answering link, ready to send, and how they pay for
 * matches. One screen, so that a new team is set up in one go.
 */
export default function PlayerLinksSheet({
	players,
	payments,
	title,
	remindAbout,
	onPaymentType,
	onClose,
}: PlayerLinksSheetProps) {
	const { t, i18n } = useTranslation();
	const { id: teamId, name: teamName } = useWorkspace().team;
	const [links, setLinks] = useState<Record<string, AttendanceLink> | null>(null);
	const [failed, setFailed] = useState(false);
	const [copied, setCopied] = useState<string | null>(null);
	const [replacing, setReplacing] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		// All at once, before anyone taps: a phone opens its share sheet only
		// straight from the tap, not after waiting for the server.
		teamEventApi
			.getLinks(teamId)
			.then((res) => !cancelled && setLinks(Object.fromEntries(res.data.map((link) => [link.playerId, link]))))
			.catch(() => !cancelled && setFailed(true));
		return () => { cancelled = true; };
	}, [teamId]);

	const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
	const message = (url: string) =>
		remindAbout
			? t('teamManagement.attendance.links.remindMessage', { team: teamName, event: remindAbout, link: url })
			: t('teamManagement.attendance.links.message', { team: teamName, link: url });

	const share = async (url: string) => {
		try {
			await navigator.share({ text: message(url) });
		} catch {
			// The share sheet was closed; nothing to do.
		}
	};

	const copy = async (playerId: string, url: string) => {
		try {
			await navigator.clipboard.writeText(message(url));
			setCopied(playerId);
			setTimeout(() => setCopied((current) => (current === playerId ? null : current)), 2000);
		} catch {
			toast.error(t('teamManagement.attendance.links.copyError'));
		}
	};

	const replace = async (playerId: string) => {
		try {
			const { data } = await teamEventApi.resetLink(playerId);
			setLinks((prev) => ({ ...prev, [playerId]: data }));
			setReplacing(null);
			toast.success(t('teamManagement.attendance.links.replaced'));
		} catch {
			toast.error(t('teamManagement.attendance.links.replaceError'));
		}
	};

	const setType = async (player: LinkPlayer, paymentType: PlayerPaymentType) => {
		if (player.paymentType === paymentType) return;
		try {
			await teamEventApi.setPaymentType(player.id, paymentType);
			onPaymentType?.(player.id, paymentType);
		} catch {
			toast.error(t('teamManagement.attendance.links.typeError'));
		}
	};

	const action = 'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-border px-3 text-[13.5px] font-semibold';

	return (
		<FullSheet title={title} onClose={onClose}>
			<p className="text-[13.5px] leading-snug text-subtle-foreground">{remindAbout ? t('teamManagement.attendance.links.remindHint') : t('teamManagement.attendance.links.hint')}</p>
			{payments && (
				<p className="text-[13.5px] leading-snug text-subtle-foreground">{t('teamManagement.attendance.links.paymentHint')}</p>
			)}
			{failed && <p role="alert" className="text-sm text-destructive-strong">{t('teamManagement.attendance.links.loadError')}</p>}
			{players.length === 0 && (
				<p className="py-8 text-center text-sm text-muted-foreground">{t('teamManagement.events.emptyRoster')}</p>
			)}

			{players.map((player) => {
				const link = links?.[player.id];
				return (
					<section key={player.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5">
						<div className="flex items-center gap-3">
							<span
								className={`tm-player-number ${player.number == null ? 'is-unset' : ''}`}
								style={player.number == null ? undefined : { backgroundColor: 'var(--team)', color: 'var(--team-ink)' }}
							>
								{player.number ?? '–'}
							</span>
							<div className="tm-player-main">
								<h2 className="tm-player-name">{player.name}</h2>
								<span className="tm-player-meta">
									{link
										? link.lastUsedAt
											? t('teamManagement.attendance.links.opened', { date: formatDateShort(link.lastUsedAt, i18n.language) })
											: t('teamManagement.attendance.links.notOpened')
										: !failed && t('common.loading')}
								</span>
							</div>
							{link && replacing !== player.id && (
								<button
									type="button"
									onClick={() => setReplacing(player.id)}
									aria-label={t('teamManagement.attendance.links.replaceFor', { name: player.name })}
									title={t('teamManagement.attendance.links.replace')}
									className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground"
								>
									<RotateCcw className="size-4" aria-hidden />
								</button>
							)}
						</div>

						{payments && (
							<div role="group" aria-label={t('teamManagement.attendance.links.payFor', { name: player.name })} className="grid grid-cols-2 gap-2">
								{PAYMENT_TYPES.map((type) => {
									const selected = player.paymentType === type;
									return (
										<button
											key={type}
											type="button"
											aria-pressed={selected}
											onClick={() => void setType(player, type)}
											className="h-11 rounded-[10px] border border-border text-[13.5px] font-semibold"
											style={selected ? { backgroundColor: 'var(--team)', borderColor: 'var(--team)', color: 'var(--team-ink)' } : undefined}
										>
											{t(`teamManagement.attendance.paymentType.${type}`)}
										</button>
									);
								})}
							</div>
						)}

						{replacing === player.id ? (
							<div className="flex flex-col gap-2 rounded-[10px] bg-muted p-3">
								<p className="text-[13px] leading-snug">{t('teamManagement.attendance.links.replaceHint')}</p>
								<div className="flex gap-2">
									<button type="button" onClick={() => setReplacing(null)} className={`${action} bg-card`}>
										{t('common.cancel')}
									</button>
									<button type="button" onClick={() => void replace(player.id)} className={`${action} bg-card text-destructive-strong`}>
										{t('teamManagement.attendance.links.replace')}
									</button>
								</div>
							</div>
						) : link && (
							<div className="flex gap-2">
								{canShare ? (
									<button type="button" onClick={() => void share(link.url)} className={action}>
										<Send className="size-4" aria-hidden />
										{t('teamManagement.attendance.links.send')}
									</button>
								) : (
									<a
										href={`https://wa.me/?text=${encodeURIComponent(message(link.url))}`}
										target="_blank"
										rel="noreferrer"
										className={action}
									>
										<MessageCircle className="size-4" aria-hidden />
										WhatsApp
									</a>
								)}
								<button type="button" onClick={() => void copy(player.id, link.url)} className={action}>
									<Copy className="size-4" aria-hidden />
									{copied === player.id
										? t('teamManagement.attendance.links.copied')
										: t('teamManagement.attendance.links.copy')}
								</button>
							</div>
						)}
					</section>
				);
			})}
		</FullSheet>
	);
}
