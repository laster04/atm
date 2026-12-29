import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AxiosError } from 'axios';
import { teamEventApi } from '@/services/api';
import { TeamEventType } from '@types';
import { fromZonedInput, zonedDayKey } from '@/utils/date';
import { card, lineButton, mainButton } from './ui';

const TYPES = [TeamEventType.TRAINING, TeamEventType.MATCH, TeamEventType.MEETING, TeamEventType.OTHER];

/** A training, a meeting or a friendly. League fixtures appear on their own. */
export default function NewEventForm({ teamId, onCancel, onCreated }: {
	teamId: string;
	onCancel: () => void;
	onCreated: () => Promise<void>;
}) {
	const { t } = useTranslation();
	const id = useId();
	const nameOf = (type: TeamEventType) => (type === TeamEventType.OTHER ? '' : t(`teamManagement.events.type.${type}`));
	const [type, setType] = useState<TeamEventType>(TeamEventType.TRAINING);
	const [title, setTitle] = useState(() => nameOf(TeamEventType.TRAINING));
	// Tomorrow at 18:00, as a day in the app zone.
	const [startsAt, setStartsAt] = useState(() => `${zonedDayKey(new Date(Date.now() + 86400000))}T18:00`);
	const [location, setLocation] = useState('');
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');

	const pick = (next: TeamEventType) => {
		// The name follows the type until someone writes their own.
		if (!title.trim() || title === nameOf(type)) setTitle(nameOf(next));
		setType(next);
	};

	const create = async (event: FormEvent) => {
		event.preventDefault();
		setError('');
		setSaving(true);
		try {
			await teamEventApi.create(teamId, {
				type,
				title: title.trim(),
				// The input gives wall-clock time in the app zone; the API stores an instant.
				startsAt: fromZonedInput(startsAt) ?? startsAt,
				location: location.trim() || null,
			});
			await onCreated();
		} catch (err) {
			setError((err as AxiosError<{ error: string }>).response?.data?.error || t('teamManagement.events.saveError'));
			setSaving(false);
		}
	};

	const field = 'h-12 w-full rounded-lg border border-slate-300 bg-card px-3 text-base';
	const label = 'text-sm font-semibold';

	return (
		<form onSubmit={(event) => void create(event)} className={`${card} flex flex-col gap-3.5 p-4`}>
			<h2 className="text-lg font-extrabold tracking-tight">{t('teamHub.program.add')}</h2>
			<div role="group" aria-label={t('teamHub.program.addType')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{TYPES.map((option) => (
					<button
						key={option}
						type="button"
						aria-pressed={option === type}
						onClick={() => pick(option)}
						className={`h-11 rounded-[10px] text-[14.5px] font-semibold ${
							option === type ? 'bg-[color:var(--team)] text-[color:var(--team-ink)]' : 'border border-slate-300'
						}`}
					>
						{t(`teamManagement.events.type.${option}`)}
					</button>
				))}
			</div>
			<div className="flex flex-col gap-1.5">
				<label htmlFor={`${id}-title`} className={label}>{t('teamHub.program.what')}</label>
				<input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
			</div>
			<div className="flex flex-col gap-1.5">
				<label htmlFor={`${id}-when`} className={label}>{t('teamHub.program.when')}</label>
				<input id={`${id}-when`} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={field} />
			</div>
			<div className="flex flex-col gap-1.5">
				<label htmlFor={`${id}-where`} className={label}>{t('teamHub.program.where')}</label>
				<input id={`${id}-where`} value={location} onChange={(e) => setLocation(e.target.value)} className={field} />
			</div>
			{error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}
			<div className="grid grid-cols-2 gap-2">
				<button type="button" onClick={onCancel} className={lineButton}>{t('common.cancel')}</button>
				<button type="submit" disabled={saving || !title.trim() || !startsAt} className={mainButton}>{t('teamManagement.pwa.add')}</button>
			</div>
		</form>
	);
}
