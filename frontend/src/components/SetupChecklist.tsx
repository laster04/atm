import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, ChevronRight } from 'lucide-react';
import { card, mainButton, rows, Section } from '@/components/manager/ui';

export interface SetupStep {
	id: string;
	title: string;
	/** Where the step stands, e.g. "6 teams" or "0 of 30 dated". */
	status: string;
	/** Why it matters; shown only while it is the next step. */
	body: string;
	action: string;
	run: () => void;
	done: boolean;
	/** Another way to do the same, e.g. importing a schedule instead of generating it. */
	instead?: { label: string; run: () => void };
	/** A way past a step that is fine to leave, e.g. running the teams yourself. */
	skip?: { label: string; run: () => void };
}

interface SetupChecklistProps {
	steps: SetupStep[];
	title: string;
	guide: { to: string; label: string };
}

/**
 * Setting something up, in the order it is actually built: the first open step
 * is spelled out in its place as the one thing to do next. Shared by the season
 * and team manager screens, inside their frame and in its colour.
 */
export default function SetupChecklist({ steps, title, guide }: SetupChecklistProps) {
	const { t } = useTranslation();
	const nextIndex = steps.findIndex((step) => !step.done);
	if (nextIndex < 0) return null;
	const doneCount = steps.filter((step) => step.done).length;
	const textButton = 'h-11 text-[15px] font-bold text-[color:var(--team-text)]';

	return (
		<Section title={title} aside={t('setupChecklist.progress', { done: doneCount, total: steps.length })}>
			<div className="flex h-2.5 gap-1" aria-hidden>
				{steps.map((step) => (
					<span key={step.id} className={`flex-1 rounded ${step.done ? 'bg-success-strong' : 'border-[1.5px] border-slate-400 bg-card'}`} />
				))}
			</div>
			<ol className={rows}>
				{steps.map((step, index) => {
					const isNext = index === nextIndex;
					return (
						<li key={step.id} aria-current={isNext ? 'step' : undefined} className={isNext ? 'bg-[color:var(--team-soft)] pb-3.5' : ''}>
							<div className="flex min-h-[60px] items-center gap-3 px-3.5 py-2.5">
								<span className={`flex size-[34px] shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${
									step.done
										? 'bg-green-100 text-success-strong'
										: isNext ? 'bg-[color:var(--team)] text-[color:var(--team-ink)]' : 'border-[1.5px] border-slate-400 text-subtle-foreground'
								}`}>
									{step.done ? (
										<>
											<Check className="size-[19px]" strokeWidth={3} aria-hidden />
											<span className="sr-only">{t('setupChecklist.done')}</span>
										</>
									) : index + 1}
								</span>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-base font-bold leading-snug">{step.title}</span>
									<span className="text-sm text-subtle-foreground">{step.status}</span>
								</span>
							</div>
							{isNext && (
								<div className="flex flex-col gap-2.5 pl-[60px] pr-3.5">
									<p>{step.body}</p>
									<button type="button" onClick={step.run} className={mainButton}>{step.action}</button>
									{step.instead && <button type="button" onClick={step.instead.run} className={textButton}>{step.instead.label}</button>}
									{step.skip && <button type="button" onClick={step.skip.run} className={textButton}>{step.skip.label}</button>}
								</div>
							)}
						</li>
					);
				})}
			</ol>
			<Link to={guide.to} className={`${card} flex min-h-12 items-center gap-3 px-3.5 py-2.5 font-semibold`}>
				<span className="flex-1">{guide.label}</span>
				<ChevronRight className="size-[18px] shrink-0 text-subtle-foreground" aria-hidden />
			</Link>
		</Section>
	);
}
