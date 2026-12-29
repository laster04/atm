import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Plus } from 'lucide-react';
import { getLocale } from '@/utils/date';
import { sortProgram, type ProgramFilter, type ProgramItem } from '../program';
import { useWorkspace } from '../workspace';
import NewEventForm from './NewEventForm';
import ProgramRow from './ProgramRow';
import Shell, { headerAction, TabHeader } from './Shell';
import { card, Chips, Empty, rows, Section } from './ui';

/** Everything the team turns up to, matches and trainings together, in the order it comes. */
export default function ProgramTab() {
	const { t, i18n } = useTranslation();
	const { team, events, claims, program, refresh } = useWorkspace();
	const [params, setParams] = useSearchParams();
	const [filter, setFilter] = useState<ProgramFilter>('all');
	const [showPast, setShowPast] = useState(false);
	const adding = params.get('add') === '1';

	const setAdding = (next: boolean) =>
		setParams((prev) => {
			if (next) prev.set('add', '1');
			else prev.delete('add');
			return prev;
		}, { replace: true });

	const sections = useMemo(
		() => sortProgram(
			program.filter((item) => filter === 'all' || item.isMatch === (filter === 'matches')),
			team.id,
			claims
		),
		[program, filter, team.id, claims]
	);

	const monthName = (month: string) => {
		const [year, index] = month.split('-').map(Number);
		const name = new Date(Date.UTC(year, index - 1, 1)).toLocaleDateString(getLocale(i18n.language), {
			timeZone: 'UTC',
			month: 'long',
			...(year !== new Date().getFullYear() && { year: 'numeric' }),
		});
		return name[0].toLocaleUpperCase(i18n.language) + name.slice(1);
	};

	const group = (title: string, items: ProgramItem[], withMonth = false) => items.length > 0 && (
		<Section key={title} title={title}>
			<div className={rows}>{items.map((item) => <ProgramRow key={item.key} item={item} withMonth={withMonth} />)}</div>
		</Section>
	);

	const nothingAhead = !sections.missingResult.length && !sections.thisWeek.length && !sections.later.length
		&& !sections.undated.length && !sections.calledOff.length;

	return (
		<Shell
			tab="program"
			replace
			header={
				<TabHeader
					title={t('teamHub.nav.program')}
					action={!adding && (
						<button type="button" onClick={() => setAdding(true)} className={headerAction}>
							<Plus className="size-[18px]" strokeWidth={2.5} aria-hidden />
							{t('teamManagement.pwa.add')}
						</button>
					)}
				/>
			}
		>
			<div className="flex flex-col gap-[22px]">
				{adding && (
					<NewEventForm
						teamId={team.id}
						onCancel={() => setAdding(false)}
						onCreated={async () => {
							await refresh();
							setAdding(false);
						}}
					/>
				)}

				<Chips
					label={t('teamHub.program.filter')}
					value={filter}
					onChange={setFilter}
					options={[
						{ id: 'all', label: t('teamHub.program.all') },
						{ id: 'matches', label: t('teamHub.program.matches') },
						{ id: 'events', label: t('teamHub.program.events') },
					]}
				/>

				{!events && <p role="alert" className="text-destructive-strong">{t('teamManagement.events.loadError')}</p>}

				{group(t('teamHub.program.missingResult'), sections.missingResult, true)}
				{group(t('teamHub.program.thisWeek'), sections.thisWeek)}
				{sections.later.map(({ month, items }) => group(monthName(month), items))}
				{group(t('teamManagement.pwa.notScheduledYet'), sections.undated)}
				{group(t('teamHub.program.calledOff'), sections.calledOff, true)}

				{nothingAhead && <Empty>{t('teamHub.program.empty')}</Empty>}

				{sections.past.length > 0 && (
					<section className="flex flex-col gap-2.5">
						<button
							type="button"
							aria-expanded={showPast}
							onClick={() => setShowPast(!showPast)}
							className={`${card} flex min-h-14 items-center gap-2.5 px-3.5 text-left font-bold`}
						>
							<span className="flex-1">{t('teamHub.program.past')}</span>
							<span className="text-sm font-normal text-subtle-foreground">{sections.past.length}</span>
							<ChevronDown className={`size-[18px] text-subtle-foreground ${showPast ? 'rotate-180' : ''}`} aria-hidden />
						</button>
						{showPast && (
							<div className={rows}>{sections.past.map((item) => <ProgramRow key={item.key} item={item} withMonth />)}</div>
						)}
					</section>
				)}
			</div>
		</Shell>
	);
}
