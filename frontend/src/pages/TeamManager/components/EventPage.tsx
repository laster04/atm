import { useCallback, useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { teamEventApi } from '@/services/api';
import { useGoBack } from '@/hooks';
import type { TeamEventDetail } from '@types';
import { formatGameDateTime } from '@/utils/date';
import { useWorkspace } from '../workspace';
import { AnswersSheet, ComingSection, useAnswers, WhoComes } from './Attendance';
import MatchPayments from './MatchPayments';
import Shell, { DetailHeader, tabPath } from './Shell';
import { card, lineButton, Section } from './ui';

/** A training, a meeting or a friendly: who is coming, and for a friendly also who has paid. */
export default function EventPage() {
	const { eventId = '' } = useParams<{ eventId: string }>();
	const { t, i18n } = useTranslation();
	const { team } = useWorkspace();
	const program = tabPath(team.id, 'program');
	const goBack = useGoBack(program);

	const [event, setEvent] = useState<TeamEventDetail | null>(null);
	const [failed, setFailed] = useState(false);
	const [editing, setEditing] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const { answer } = useAnswers(event, setEvent);

	const load = useCallback(
		() => teamEventApi.getById(eventId).then((res) => setEvent(res.data)).catch(() => setFailed(true)),
		[eventId]
	);
	useEffect(() => {
		window.scrollTo(0, 0);
		void load();
	}, [load]);

	// A league fixture has one page, and it is the match - unless its season is
	// hidden from the team, which leaves the attendance kept here.
	if (event?.gameId && team.games?.some((game) => game.id === event.gameId)) return <Navigate to={`/team-management/${event.teamId}/game/${event.gameId}`} replace />;

	const header = (
		<DetailHeader
			fallback={program}
			backLabel={t('teamHub.nav.program')}
			title={event?.title ?? ''}
			subtitle={event && [formatGameDateTime(event.startsAt, i18n.language), event.location].filter(Boolean).join(' · ')}
		/>
	);
	if (!event) {
		return (
			<Shell tab="program" header={header}>
				<p className="py-10 text-center text-subtle-foreground">{failed ? t('teamManagement.attendance.eventError') : t('common.loading')}</p>
			</Shell>
		);
	}

	const past = new Date(event.startsAt).getTime() <= Date.now();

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

	return (
		<Shell tab="program" header={header}>
			<div className="flex flex-col gap-[22px]">
				{event.description && <p className="whitespace-pre-line text-subtle-foreground">{event.description}</p>}

				{past ? (
					<Section title={t('teamManagement.attendance.whoCame')}>
						<WhoComes event={event} past />
						<button type="button" onClick={() => setEditing(true)} className={lineButton}>{t('teamManagement.attendance.editAnswers')}</button>
					</Section>
				) : (
					<ComingSection event={event} setEvent={setEvent} reload={() => void load()} />
				)}

				{event.payments && (
					<MatchPayments title={t('teamHub.payments.forMatch')} event={event} past={past} setEvent={setEvent} reload={() => void load()} />
				)}

				{!past && !event.gameId && (confirming ? (
					<div className={`${card} flex flex-col gap-3 p-3.5`}>
						<p>{t('teamManagement.attendance.deleteHint')}</p>
						<div className="grid grid-cols-2 gap-2">
							<button type="button" onClick={() => setConfirming(false)} className={lineButton}>{t('common.cancel')}</button>
							<button
								type="button"
								disabled={deleting}
								onClick={() => void remove()}
								className="min-h-12 rounded-lg bg-destructive-strong text-[15.5px] font-bold text-white disabled:opacity-60"
							>
								{t('teamManagement.events.delete')}
							</button>
						</div>
					</div>
				) : (
					<button type="button" onClick={() => setConfirming(true)} className="flex h-11 items-center justify-center gap-2 font-semibold text-destructive-strong">
						<Trash2 className="size-[18px]" aria-hidden />
						{t('teamManagement.events.delete')}
					</button>
				))}
			</div>

			{editing && (
				<AnswersSheet
					event={event}
					title={t('teamManagement.attendance.whoCame')}
					onAnswer={(player, status) => void answer(player, status)}
					onClose={() => { setEditing(false); void load(); }}
				/>
			)}
		</Shell>
	);
}
