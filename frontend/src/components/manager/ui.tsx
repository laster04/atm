import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CalendarDays, ChevronRight, type LucideIcon } from 'lucide-react';
import { APP_TIME_ZONE, getLocale } from '@/utils/date';

/*
 * The building blocks of the team and the season manager: every screen of
 * theirs is made of these. Colours come from the frame's custom properties.
 */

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

const TILE_TONE = {
	plain: 'bg-secondary',
	accent: 'bg-[color:var(--team-soft)] text-[color:var(--team-text)]',
	urgent: 'bg-destructive-soft text-destructive-strong',
} as const;

/** Weekday and day; a dashed calendar when there is no date yet. */
export function DayTile({ date, tone = 'plain' }: { date: string | null; tone?: keyof typeof TILE_TONE }) {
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
		<span className={`${base} ${TILE_TONE[tone]}`}>
			<span className="text-[13px] font-semibold">{part({ weekday: 'short' })}</span>
			<span className="text-[19px] font-extrabold">{part({ day: 'numeric' })}</span>
		</span>
	);
}

/** What a task asks for: a result nobody has sent is pressing, a missing date can wait. */
const TASK_TONE = {
	urgent: 'bg-destructive-soft text-destructive-strong',
	normal: 'bg-warning-soft text-warning-strong',
} as const;

export interface Task {
	id: string;
	icon: LucideIcon;
	tone: keyof typeof TASK_TONE;
	title: string;
	text: string;
	action: string;
	/** Where it gets done: a page, or something opened on this one. */
	to?: string;
	run?: () => void;
}

export function TaskList({ tasks }: { tasks: Task[] }) {
	const row = 'flex min-h-[72px] w-full items-center gap-3 px-3.5 py-3 text-left';
	return (
		<div className={rows}>
			{tasks.map((task) => {
				const content = (
					<>
						<span className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${TASK_TONE[task.tone]}`}>
							<task.icon className="size-[22px]" aria-hidden />
						</span>
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="font-bold leading-snug">{task.title}</span>
							<span className="text-sm text-subtle-foreground">{task.text}</span>
						</span>
						<span className="shrink-0 text-sm font-bold text-[color:var(--team-text)]">{task.action}</span>
					</>
				);
				return task.to
					? <Link key={task.id} to={task.to} className={row}>{content}</Link>
					: <button key={task.id} type="button" onClick={task.run} className={row}>{content}</button>;
			})}
		</div>
	);
}

interface IconRowProps {
	icon: LucideIcon;
	title: string;
	text?: ReactNode;
	/** A row leads to a page, opens something here, or only says how things stand. */
	to?: string;
	onClick?: () => void;
	/** Something waiting there. */
	count?: number;
	expanded?: boolean;
}

/** One line of a settings-like list: what it is, how it stands, and the way in. */
export function IconRow({ icon: Icon, title, text, to, onClick, count, expanded }: IconRowProps) {
	const content = (
		<>
			<span className="flex size-[42px] shrink-0 items-center justify-center rounded-lg bg-[color:var(--team-soft)] text-[color:var(--team-text)]">
				<Icon className="size-[22px]" aria-hidden />
			</span>
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="text-base font-bold">{title}</span>
				{text && <span className="text-sm text-subtle-foreground">{text}</span>}
			</span>
			{!!count && (
				<span className="min-w-6 shrink-0 rounded-full bg-destructive-strong px-1.5 text-center text-[13px] font-bold tabular-nums leading-6 text-white">{count}</span>
			)}
			{(to || onClick) && (
				<ChevronRight className={`size-[18px] shrink-0 text-subtle-foreground transition-transform ${expanded ? 'rotate-90' : ''}`} aria-hidden />
			)}
		</>
	);
	const className = 'flex min-h-[66px] w-full items-center gap-3 px-3.5 py-2.5 text-left';
	if (to) return <Link to={to} className={className}>{content}</Link>;
	if (onClick) return <button type="button" onClick={onClick} aria-expanded={expanded} className={className}>{content}</button>;
	return <div className={className}>{content}</div>;
}

/** The things done most often, one press away. */
export const quickLink = `${card} flex min-h-[60px] items-center gap-2.5 px-3 py-2.5 text-left text-[14.5px] font-semibold leading-tight`;
export const quickIcon = 'size-[22px] shrink-0 text-[color:var(--team-text)]';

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
