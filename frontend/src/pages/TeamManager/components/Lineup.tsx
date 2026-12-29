import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Minus, Plus } from 'lucide-react';
import type { StatKey } from '@types';
import { lineButton, rows } from './ui';

/** One player's line on the match sheet. */
export interface Line {
	playerId: string;
	name: string;
	number: number | null;
	played: boolean;
	/** Only the numbers the sport keeps. */
	values: Partial<Record<StatKey, number>>;
	statId?: string;
}

/** Penalty minutes come in twos on the ice; everything else steps by one. */
const STEP: Partial<Record<StatKey, number>> = { penaltyMinutes: 2 };
/**
 * Fields that can also be typed: basketball points, as tapping to 24 one at a
 * time is no way to keep score, and penalty minutes, as a 5 or 10 minute
 * penalty is out of reach in steps of two.
 */
const TYPED: StatKey[] = ['points', 'penaltyMinutes'];

const round = 'flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-slate-300 bg-card disabled:opacity-40';

interface LineupProps {
	lines: Line[];
	fields: StatKey[];
	/** Whose rows show at first; the rest of the roster is one press away. */
	first: string[];
	/** Closed to changes: a confirmed match, or one kept by a match report. */
	locked: boolean;
	onChange: (playerId: string, changes: Partial<Line>) => void;
}

/** Who played, and what they did: a tap on a player opens their numbers. */
export default function Lineup({ lines, fields, first, locked, onChange }: LineupProps) {
	const { t } = useTranslation();
	const [open, setOpen] = useState<string | null>(null);
	const [showRest, setShowRest] = useState(false);

	const listed = lines.filter((line) => first.includes(line.playerId));
	const rest = lines.filter((line) => !first.includes(line.playerId));
	const shown = locked ? lines.filter((line) => line.played) : showRest || listed.length === 0 ? [...listed, ...rest] : listed;

	const setValue = (line: Line, field: StatKey, value: number) =>
		onChange(line.playerId, { values: { ...line.values, [field]: Math.max(0, value) }, played: true });

	return (
		<>
			<div className={rows}>
				{fields.length > 0 && (
					<div className="flex justify-end px-3 pt-2 text-[13px] text-subtle-foreground" aria-hidden>
						{fields.map((field) => <span key={field} className="w-[42px] text-center">{t(`teamHub.match.column.${field}`)}</span>)}
					</div>
				)}
				{shown.map((line) => {
					const expanded = open === line.playerId && line.played && !locked && fields.length > 0;
					const numbers = fields.map((field) => {
						const value = line.values[field] ?? 0;
						return (
							<span key={field} className={`w-[42px] shrink-0 text-center tabular-nums ${value ? 'font-bold' : 'text-subtle-foreground'}`}>
								{line.played ? value : ''}
							</span>
						);
					});
					const name = (
						<span className={`min-w-0 flex-1 truncate font-semibold ${line.played ? '' : 'text-subtle-foreground'}`}>
							{line.name}
							{line.number != null && <span className="ml-1.5 font-normal tabular-nums text-subtle-foreground">{line.number}</span>}
						</span>
					);
					if (locked) {
						return <div key={line.playerId} className="flex min-h-12 items-center px-3">{name}{numbers}</div>;
					}
					return (
						<div key={line.playerId} className={expanded ? 'bg-[color:var(--team-soft)]' : ''}>
							<div className="flex min-h-[52px] items-center pr-3">
								<button
									type="button"
									role="checkbox"
									aria-checked={line.played}
									aria-label={line.name}
									onClick={() => onChange(line.playerId, { played: !line.played })}
									className="flex h-[52px] w-[46px] shrink-0 items-center justify-center"
								>
									<span className={`flex size-6 items-center justify-center rounded-md ${
										line.played ? 'bg-[color:var(--team)] text-[color:var(--team-ink)]' : 'border-2 border-slate-400'
									}`}>
										{line.played && <Check className="size-4" strokeWidth={3} aria-hidden />}
									</span>
								</button>
								<button
									type="button"
									aria-expanded={line.played && fields.length > 0 ? expanded : undefined}
									onClick={() => {
										if (!line.played) onChange(line.playerId, { played: true });
										else if (fields.length > 0) setOpen(expanded ? null : line.playerId);
									}}
									className="flex h-[52px] min-w-0 flex-1 items-center text-left"
								>
									{name}
									{numbers}
								</button>
							</div>
							{expanded && (
								<div className="flex flex-col gap-2 pb-3.5 pl-[46px] pr-3">
									{fields.map((field) => {
										const value = line.values[field] ?? 0;
										const label = t(`stats.long.${field}`);
										const step = STEP[field] ?? 1;
										return (
											<div key={field} className="flex items-center gap-2">
												<span className="flex-1 font-semibold">{label}</span>
												<button type="button" aria-label={t('teamHub.match.less', { what: label })} disabled={value === 0} onClick={() => setValue(line, field, value - step)} className={round}>
													<Minus className="size-[19px]" aria-hidden />
												</button>
												{TYPED.includes(field) ? (
													<input
														type="number"
														min={0}
														inputMode="numeric"
														aria-label={label}
														value={value}
														onChange={(e) => setValue(line, field, Number(e.target.value) || 0)}
														className="sm-score-input h-11 w-11 bg-transparent text-center text-[19px] font-extrabold tabular-nums"
													/>
												) : (
													<output className="w-11 text-center text-[19px] font-extrabold tabular-nums">{value}</output>
												)}
												<button type="button" aria-label={t('teamHub.match.more', { what: label })} onClick={() => setValue(line, field, value + step)} className={round}>
													<Plus className="size-[19px]" aria-hidden />
												</button>
											</div>
										);
									})}
								</div>
							)}
						</div>
					);
				})}
			</div>
			{!locked && listed.length > 0 && rest.length > 0 && !showRest && (
				<button type="button" onClick={() => setShowRest(true)} className={lineButton}>
					<ChevronDown className="size-[19px]" aria-hidden />
					{t('teamHub.match.addPlayer', { count: rest.length })}
				</button>
			)}
		</>
	);
}
