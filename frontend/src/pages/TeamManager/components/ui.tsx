import { useTranslation } from 'react-i18next';
import type { Tally } from '../program';

/* What only the team manager needs, next to the blocks shared with the season manager. */
export * from '@/components/manager/ui';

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
