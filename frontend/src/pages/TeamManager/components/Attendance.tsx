import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { teamEventApi } from '@/services/api';
import { AttendanceStatus, type TeamEventDetail, type TeamEventPlayer } from '@types';
import { formatGameDateTime } from '@/utils/date';
import { tallyAnswers } from '../program';
import PlayerLinksSheet from './PlayerLinksSheet';
import { ANSWER_GROUPS, AnswerBar, card, Empty, FullSheet, mainButton, rows, Section } from './ui';

const STATUS = {
	coming: AttendanceStatus.ATTENDING,
	maybe: AttendanceStatus.MAYBE,
	silent: AttendanceStatus.NO_RESPONSE,
	notComing: AttendanceStatus.NOT_ATTENDING,
} as const;

const ANSWERS = [
	{ status: AttendanceStatus.ATTENDING, key: 'yes', tone: 'border-success-strong bg-success-strong text-white' },
	{ status: AttendanceStatus.MAYBE, key: 'maybe', tone: 'border-warning-strong bg-warning-strong text-white' },
	{ status: AttendanceStatus.NOT_ATTENDING, key: 'no', tone: 'border-destructive-strong bg-destructive-strong text-white' },
] as const;

/** Saves a manager's answer for a player; the row changes at once and goes back if it fails. */
export function useAnswers(event: TeamEventDetail | null, setEvent: (change: (prev: TeamEventDetail | null) => TeamEventDetail | null) => void) {
	const { t } = useTranslation();
	const patch = (playerId: string, changes: Partial<TeamEventPlayer>) =>
		setEvent((prev) => prev && { ...prev, players: prev.players.map((p) => (p.id === playerId ? { ...p, ...changes } : p)) });

	const answer = async (player: TeamEventPlayer, status: AttendanceStatus): Promise<boolean> => {
		if (!event || player.status === status) return true;
		patch(player.id, { status });
		try {
			// The note goes along: an answer sent without one would clear it.
			await teamEventApi.setAttendance(event.id, player.id, status, player.note);
			return true;
		} catch {
			patch(player.id, { status: player.status });
			toast.error(t('teamManagement.events.answerError'));
			return false;
		}
	};
	return { patch, answer };
}

function AnswerRow({ player, onAnswer }: { player: TeamEventPlayer; onAnswer: (status: AttendanceStatus) => void }) {
	const { t } = useTranslation();
	return (
		<div className="flex items-center gap-1.5 px-3 py-2">
			<span className="min-w-0 flex-1 font-semibold leading-tight">{player.name}</span>
			<span role="group" aria-label={player.name} className="flex shrink-0 gap-1.5">
				{ANSWERS.map(({ status, key, tone }) => (
					<button
						key={status}
						type="button"
						aria-pressed={player.status === status}
						onClick={() => onAnswer(status)}
						className={`h-11 rounded-[10px] border px-2.5 text-sm font-semibold ${player.status === status ? tone : 'border-slate-300 bg-card'}`}
					>
						{t(`teamHub.match.answer.${key}`)}
					</button>
				))}
			</span>
		</div>
	);
}

/** Who said what, by name, with the bar on top. */
export function WhoComes({ event, past }: { event: TeamEventDetail; past: boolean }) {
	const { t } = useTranslation();
	return (
		<div className={`${card} flex flex-col gap-3.5 p-3.5`}>
			<AnswerBar tally={tallyAnswers(event.players)} />
			<dl className="flex flex-col gap-3">
				{ANSWER_GROUPS.map(({ key, className }) => {
					const members = event.players.filter((p) => p.status === STATUS[key]);
					if (members.length === 0) return null;
					return (
						<div key={key} className="grid grid-cols-[14px_minmax(0,1fr)] gap-x-2.5">
							<span className={`mt-1 size-3.5 rounded ${className}`} aria-hidden />
							<dt className="font-bold">
								{t(`teamManagement.attendance.group.${past ? 'past' : 'future'}.${key}`)} {members.length}
							</dt>
							<dd className="col-start-2 text-sm text-subtle-foreground">
								{members.map((p) => (p.note ? `${p.name} (${p.note})` : p.name)).join(', ')}
							</dd>
						</div>
					);
				})}
			</dl>
		</div>
	);
}

/** The whole roster's answers, for a manager putting them right. */
export function AnswersSheet({ event, title, onAnswer, onClose }: {
	event: TeamEventDetail;
	title: string;
	onAnswer: (player: TeamEventPlayer, status: AttendanceStatus) => void;
	onClose: () => void;
}) {
	return (
		<FullSheet title={title} onClose={onClose}>
			<div className={rows}>
				{event.players.map((player) => (
					<AnswerRow key={player.id} player={player} onAnswer={(status) => onAnswer(player, status)} />
				))}
			</div>
		</FullSheet>
	);
}

interface ComingProps {
	event: TeamEventDetail;
	setEvent: (change: (prev: TeamEventDetail | null) => TeamEventDetail | null) => void;
	reload: () => void;
}

/** Before it starts: who is coming, and the players who have not said yet. */
export function ComingSection({ event, setEvent, reload }: ComingProps) {
	const { t, i18n } = useTranslation();
	const { answer } = useAnswers(event, setEvent);
	const [sheet, setSheet] = useState<'remind' | 'edit' | null>(null);
	// Answered here on their behalf: they keep their row, so that no other one
	// moves under the finger.
	const [answered, setAnswered] = useState<string[]>([]);

	const silent = event.players.filter((p) => p.status === AttendanceStatus.NO_RESPONSE);
	const listed = event.players.filter((p) => p.status === AttendanceStatus.NO_RESPONSE || answered.includes(p.id));
	const coming = event.players.filter((p) => p.status === AttendanceStatus.ATTENDING).length;

	if (event.players.length === 0) {
		return (
			<Section title={t('teamManagement.attendance.whoComes')}>
				<Empty>{t('teamManagement.events.emptyRoster')}</Empty>
			</Section>
		);
	}

	return (
		<>
			<Section title={t('teamManagement.attendance.whoComes')} aside={t('teamHub.match.comingOf', { coming, count: event.players.length })}>
				<WhoComes event={event} past={false} />
				<button type="button" onClick={() => setSheet('edit')} className="h-11 self-start text-[15px] font-bold text-[color:var(--team-text)]">
					{t('teamManagement.attendance.editAnswers')}
				</button>
			</Section>

			{listed.length > 0 && (
				<Section title={silent.length > 0 ? t('teamHub.home.unanswered', { count: silent.length }) : t('teamHub.match.allAnswered')}>
					{silent.length > 0 && (
						<button type="button" onClick={() => setSheet('remind')} className={mainButton}>
							<Send className="size-[19px]" aria-hidden />
							{t('teamManagement.attendance.remind', { count: silent.length })}
						</button>
					)}
					<div className={rows}>
						{listed.map((player) => (
							<AnswerRow
								key={player.id}
								player={player}
								onAnswer={(status) => {
									setAnswered((prev) => (prev.includes(player.id) ? prev : [...prev, player.id]));
									void answer(player, status);
								}}
							/>
						))}
					</div>
				</Section>
			)}

			{sheet === 'edit' && (
				<AnswersSheet
					event={event}
					title={t('teamManagement.attendance.whoComes')}
					onAnswer={(player, status) => void answer(player, status)}
					onClose={() => { setSheet(null); reload(); }}
				/>
			)}
			{sheet === 'remind' && (
				<PlayerLinksSheet
					players={silent}
					payments={false}
					title={t('teamManagement.attendance.links.remindTitle')}
					remindAbout={`${event.title} (${formatGameDateTime(event.startsAt, i18n.language)})`}
					onClose={() => { setSheet(null); reload(); }}
				/>
			)}
		</>
	);
}
