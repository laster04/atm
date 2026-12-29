import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CalendarDays } from 'lucide-react';
import { APP_TIME_ZONE, getLocale } from '@/utils/date';
import type { Tally } from '../program';

/* The team manager's building blocks: every screen is made of these. */

export const card = 'rounded-xl border border-border bg-card';
/** Rows inside a card, with a line between them. */
export const rows = `${card} divide-y divide-border overflow-hidden`;

const button = 'flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-[15.5px] font-bold disabled:opacity-60';
export const mainButton = `${button} bg-[color:var(--team)] text-[color:var(--team-ink)]`;
export const softButton = `${button} bg-[color:var(--team-soft)] text-[color:var(--team-text)]`;
export const lineButton = `${button} border border-slate-300 bg-card text-foreground`;

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-2.5">
			<div className="flex items-baseline justify-between gap-3">
				<h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
				{aside && <span className="shrink-0 text-sm text-subtle-foreground">{aside}</span>}
			</div>
			{children}
		</section>
	);
}

export function Empty({ children }: { children: ReactNode }) {
	return (
		<div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-subtle-foreground">{children}</div>
	);
}

/** A choice between a few views or filters. */
export function Chips<T extends string>({ label, options, value, onChange }: {
	label: string;
	options: { id: T; label: string }[];
	value: T;
	onChange: (id: T) => void;
}) {
	return (
		<div role="group" aria-label={label} className="flex flex-wrap gap-2">
			{options.map((option) => (
				<button
					key={option.id}
					type="button"
					aria-pressed={option.id === value}
					onClick={() => onChange(option.id)}
					className={`h-11 rounded-full px-4 text-[14.5px] font-semibold ${
						option.id === value ? 'bg-foreground text-white' : 'border border-slate-300 bg-card'
					}`}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

/** Weekday and day; a dashed calendar when there is no date yet. */
export function DayTile({ date, match }: { date: string | null; match: boolean }) {
	const { i18n } = useTranslation();
	const base = 'flex h-14 w-[50px] shrink-0 flex-col items-center justify-center rounded-lg leading-tight';
	if (!date) {
		return (
			<span className={`${base} border-[1.5px] border-dashed border-slate-400 text-subtle-foreground`}>
				<CalendarDays className="size-[22px]" aria-hidden />
			</span>
		);
	}
	const part = (options: Intl.DateTimeFormatOptions) =>
		new Date(date).toLocaleDateString(getLocale(i18n.language), { timeZone: APP_TIME_ZONE, ...options });
	return (
		<span className={`${base} ${match ? 'bg-[color:var(--team-soft)] text-[color:var(--team-text)]' : 'bg-secondary'}`}>
			<span className="text-[13px] font-semibold">{part({ weekday: 'short' })}</span>
			<span className="text-[19px] font-extrabold">{part({ day: 'numeric' })}</span>
		</span>
	);
}

/** The answers in reading order, each with its colour in the bar and in the key. */
export const ANSWER_GROUPS = [
	{ key: 'coming', className: 'bg-[color:var(--team)]' },
	{ key: 'maybe', className: 'bg-brand' },
	{ key: 'silent', className: 'border-[1.5px] border-slate-400 bg-card' },
	{ key: 'notComing', className: 'bg-slate-300' },
] as const satisfies readonly { key: keyof Tally; className: string }[];

export function AnswerBar({ tally }: { tally: Tally }) {
	return (
		<div className="flex h-3 gap-[3px]" aria-hidden>
			{ANSWER_GROUPS.filter(({ key }) => tally[key] > 0).map(({ key, className }) => (
				<span key={key} className={`min-w-2 rounded-[3px] first:rounded-l-full last:rounded-r-full ${className}`} style={{ flex: `${tally[key]} 1 0` }} />
			))}
		</div>
	);
}

/** "9 are coming  2 maybe  5 have not answered" under a bar. */
export function AnswerCounts({ tally }: { tally: Tally }) {
	const { t } = useTranslation();
	return (
		<ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
			{ANSWER_GROUPS.filter(({ key }) => tally[key] > 0).map(({ key }) => (
				<li key={key}>
					<b className="tabular-nums">{tally[key]}</b> {t(`teamHub.answers.${key}`, { count: tally[key] })}
				</li>
			))}
		</ul>
	);
}

/** One press marks a match paid, the next takes it back. */
export function PaidButton({ name, paid, onToggle }: { name: string; paid: boolean; onToggle: () => void }) {
	const { t } = useTranslation();
	const label = paid ? t('teamHub.payments.paid') : t('teamHub.payments.markPaid');
	return (
		<button
			type="button"
			aria-pressed={paid}
			aria-label={`${name}: ${label}`}
			onClick={onToggle}
			className={`h-11 min-w-[112px] shrink-0 rounded-[10px] border-[1.5px] px-3.5 text-[14.5px] font-bold ${
				paid ? 'border-green-300 bg-green-100 text-success-strong' : 'border-slate-300 bg-card'
			}`}
		>
			{label}
		</button>
	);
}

/** A full-screen step over the current page, closed by the arrow or Escape. */
export function FullSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
	const { t } = useTranslation();
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
		window.addEventListener('keydown', onKey);
		// The page behind must not scroll along.
		const { overflow } = document.body.style;
		document.body.style.overflow = 'hidden';
		return () => {
			window.removeEventListener('keydown', onKey);
			document.body.style.overflow = overflow;
		};
	}, [onClose]);
	return (
		<div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-background">
			<div className="tm-team-header shrink-0 bg-[color:var(--team)] text-[color:var(--team-ink)]">
				<div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
					<button type="button" onClick={onClose} aria-label={t('common.back')} className="-ml-2.5 flex size-11 shrink-0 items-center justify-center">
						<ArrowLeft className="size-[22px]" aria-hidden />
					</button>
					<h1 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h1>
				</div>
			</div>
			<div className="flex-1 overflow-y-auto">
				<div className="mx-auto flex max-w-2xl flex-col gap-3 p-4 pb-10">{children}</div>
			</div>
		</div>
	);
}
