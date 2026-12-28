import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Lock, SearchX, WifiOff } from 'lucide-react';
import type { AxiosError } from 'axios';
import { attendanceApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PoweredByAtm } from '@/components/public';
import { DeadEnd } from '@/pages/Scorer/components/ScorerParts';
import { AttendanceStatus, type AttendancePage } from '@types';
import { APP_TIME_ZONE, formatGameTime, getLocale } from '@/utils/date';

type PageEvent = AttendancePage['events'][number];

/** A whole season of dates would bury the next match, so the rest is a tap away. */
const SHOWN_AT_FIRST = 5;

const CHIP: Partial<Record<AttendanceStatus, string>> = {
	[AttendanceStatus.ATTENDING]: 'bg-success-soft text-success-strong',
	[AttendanceStatus.MAYBE]: 'bg-warning-soft text-warning-strong',
	[AttendanceStatus.NOT_ATTENDING]: 'bg-border text-subtle-foreground',
};

/**
 * Where a player's personal link lands. Most players never make an account, so
 * the link itself says who is answering. What still waits for an answer comes
 * first; answers already given shrink to a line that can be changed until the
 * event starts.
 */
export default function AttendanceScreen() {
	const { token = '' } = useParams<{ token: string }>();
	const { t, i18n } = useTranslation();

	const [page, setPage] = useState<AttendancePage | null>(null);
	const [failed, setFailed] = useState<'missing' | 'offline' | null>(null);
	const [changing, setChanging] = useState<string | null>(null);
	const [busy, setBusy] = useState<string | null>(null);
	const [showAll, setShowAll] = useState(false);
	const [error, setError] = useState('');

	useDocumentTitle([t('attendancePage.documentTitle')]);

	useEffect(() => {
		let cancelled = false;
		attendanceApi
			.get(token)
			.then((res) => !cancelled && setPage(res.data))
			.catch((err: AxiosError) => !cancelled && setFailed(err.response?.status === 404 ? 'missing' : 'offline'));
		return () => { cancelled = true; };
	}, [token]);

	if (failed === 'missing') {
		return (
			<DeadEnd
				icon={<SearchX className="size-7" aria-hidden />}
				title={t('attendancePage.missingTitle')}
				text={t('attendancePage.missingText')}
			/>
		);
	}
	if (failed === 'offline') {
		return (
			<DeadEnd
				icon={<WifiOff className="size-7" aria-hidden />}
				title={t('attendancePage.offlineTitle')}
				text={t('attendancePage.offlineText')}
			/>
		);
	}
	if (!page) {
		return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">{t('common.loading')}</div>;
	}

	const accent = page.team.primaryColor || '#003E7E';
	const locale = getLocale(i18n.language);
	const part = (event: PageEvent, options: Intl.DateTimeFormatOptions) =>
		new Date(event.startsAt).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, ...options });

	const answer = async (event: PageEvent, status: AttendanceStatus) => {
		setError('');
		setBusy(event.id);
		try {
			setPage((await attendanceApi.answer(token, event.id, status)).data);
			setChanging(null);
		} catch (err) {
			const code = (err as AxiosError).response?.status;
			if (code === 409 || code === 404) {
				// Started, moved or cancelled while the page was open, or the link was replaced.
				setError(t('attendancePage.changedError'));
				attendanceApi.get(token).then((res) => setPage(res.data)).catch(() => setFailed('missing'));
			} else {
				setError(t('attendancePage.answerError'));
			}
		} finally {
			setBusy(null);
		}
	};

	const waiting = page.events.filter((event) => event.status === AttendanceStatus.NO_RESPONSE);
	const answered = page.events.filter((event) => event.status !== AttendanceStatus.NO_RESPONSE);
	const shown = showAll ? waiting : waiting.slice(0, SHOWN_AT_FIRST);

	const headline = page.events.length === 0
		? t('attendancePage.nothingPlanned')
		: waiting.length === 0
			? t('attendancePage.allAnswered')
			: t('attendancePage.waiting', { count: waiting.length });

	const buttons = (event: PageEvent) => (
		<div className="flex flex-col gap-1">
			<div className="grid grid-cols-2 gap-2">
				<button
					type="button"
					disabled={busy !== null}
					onClick={() => void answer(event, AttendanceStatus.ATTENDING)}
					className="h-[52px] rounded-xl text-base font-bold text-white disabled:opacity-60"
					style={{ backgroundColor: accent }}
				>
					{t('teamManagement.events.status.ATTENDING')}
				</button>
				<button
					type="button"
					disabled={busy !== null}
					onClick={() => void answer(event, AttendanceStatus.NOT_ATTENDING)}
					className="h-[52px] rounded-xl border border-switch-background bg-card text-base font-bold disabled:opacity-60"
				>
					{t('teamManagement.events.status.NOT_ATTENDING')}
				</button>
			</div>
			<button
				type="button"
				disabled={busy !== null}
				onClick={() => void answer(event, AttendanceStatus.MAYBE)}
				className="h-11 rounded-xl text-sm font-semibold text-subtle-foreground disabled:opacity-60"
			>
				{t('attendancePage.notSure')}
			</button>
		</div>
	);

	return (
		<div className="flex min-h-screen flex-col bg-background">
			<header className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pb-1 pt-5">
				<p className="text-sm text-subtle-foreground">
					{[page.player.name, page.team.name].join(' · ')}
				</p>
				<h1 className="text-balance text-[28px] font-extrabold leading-[1.15] tracking-tight">{headline}</h1>
			</header>

			<main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 p-4">
				{error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}

				{shown.map((event) => (
					<section key={event.id} className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card px-4 pb-2 pt-4">
						<div className="flex items-center gap-3.5">
							<div className="flex h-[62px] w-[68px] shrink-0 flex-col items-center justify-center rounded-xl bg-ice">
								<span className="text-xs font-semibold">{part(event, { weekday: 'short' })}</span>
								<span className="whitespace-nowrap text-[17px] font-extrabold leading-6">
									{part(event, { day: 'numeric', month: 'numeric' })}
								</span>
							</div>
							<div className="flex min-w-0 flex-col gap-0.5">
								<h2 className="text-[17px] font-bold leading-snug">{event.title}</h2>
								<span className="text-[13.5px] text-subtle-foreground">
									{[formatGameTime(event.startsAt, i18n.language), event.location].filter(Boolean).join(' · ')}
								</span>
								{event.description && (
									<span className="whitespace-pre-line text-[13.5px] text-subtle-foreground">{event.description}</span>
								)}
							</div>
						</div>
						{buttons(event)}
					</section>
				))}

				{shown.length < waiting.length && (
					<button
						type="button"
						onClick={() => setShowAll(true)}
						className="h-12 rounded-xl border border-border bg-card text-sm font-semibold"
					>
						{t('attendancePage.showMore', { count: waiting.length - shown.length })}
					</button>
				)}

				{answered.length > 0 && (
					<>
						<h2 className="mt-2 text-[17px] font-bold">{t('attendancePage.answered')}</h2>
						<div className="flex flex-col divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border bg-card">
							{answered.map((event) => (
								<div key={event.id} className="flex flex-col gap-2 py-2 pl-3.5 pr-1.5">
									<div className="flex min-h-12 items-center gap-2">
										<div className="flex min-w-0 flex-1 flex-col gap-0.5">
											<span className="truncate text-[14.5px] font-semibold">{event.title}</span>
											<span className="text-[13px] text-subtle-foreground">
												{[
													part(event, { weekday: 'short', day: 'numeric', month: 'numeric' }),
													formatGameTime(event.startsAt, i18n.language),
												].join(' · ')}
											</span>
										</div>
										<span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold ${CHIP[event.status] ?? ''}`}>
											{t(`teamManagement.events.status.${event.status}`)}
										</span>
										<button
											type="button"
											aria-expanded={changing === event.id}
											onClick={() => setChanging(changing === event.id ? null : event.id)}
											className="h-11 shrink-0 px-2 text-[13px] font-semibold text-subtle-foreground underline underline-offset-2"
										>
											{changing === event.id ? t('common.cancel') : t('attendancePage.change')}
										</button>
									</div>
									{changing === event.id && <div className="pr-2">{buttons(event)}</div>}
								</div>
							))}
						</div>
					</>
				)}
			</main>

			<footer className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 px-4 pb-6 pt-4 text-center">
				<span className="flex items-center gap-1.5 text-[12.5px] text-subtle-foreground">
					<Lock className="size-3.5 shrink-0" aria-hidden />
					{t('attendancePage.keepPrivate')}
				</span>
				<PoweredByAtm />
			</footer>
		</div>
	);
}
