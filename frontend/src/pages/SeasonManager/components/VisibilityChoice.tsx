import { useTranslation } from 'react-i18next';
import { Visibility } from '@types';
import { rows } from '@/components/manager/ui';
import { useSeason } from '../workspace';

const LEVELS = [Visibility.PUBLIC, Visibility.UNLISTED, Visibility.PRIVATE];

/** Who can see the season, one of three. Nothing is marked while `value` is null. */
export default function VisibilityChoice({ value, onChange, disabled }: {
	value: Visibility | null;
	onChange: (value: Visibility) => void;
	disabled?: boolean;
}) {
	const { t } = useTranslation();
	const { season } = useSeason();
	const league = season.league?.visibility ?? Visibility.PUBLIC;
	const note = 'rounded-lg bg-warning-soft px-3.5 py-2.5 text-sm text-warning-strong';

	return (
		<>
			<div role="radiogroup" aria-label={t('seasonHub.settings.whoSees')} className={rows}>
				{LEVELS.map((level) => (
					<button
						key={level}
						type="button"
						role="radio"
						aria-checked={level === value}
						disabled={disabled}
						onClick={() => onChange(level)}
						className="flex min-h-[66px] w-full items-center gap-3 px-3.5 py-2.5 text-left disabled:opacity-60"
					>
						<span
							className={`size-6 shrink-0 rounded-full ${level === value ? 'border-[7px] border-[color:var(--team)]' : 'border-2 border-slate-400'}`}
							aria-hidden
						/>
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="text-base font-bold">{t(`seasonManagement.visibility.${level}.title`)}</span>
							<span className="text-sm text-subtle-foreground">{t(`seasonManagement.visibility.${level}.hint`)}</span>
						</span>
					</button>
				))}
			</div>
			{/* A season is never more visible than its league; say so rather than
			    let "Published" suggest visitors can see it. */}
			{league !== Visibility.PUBLIC && <p className={note}>{t(`seasonManagement.visibility.league${league}`)}</p>}
			{/* Waiting for the League plan, the season is hidden whatever it is set to. */}
			{season.plan === 'UNPAID' && <p className={note}>{t('leaguePlan.visibilityNote')}</p>}
		</>
	);
}
