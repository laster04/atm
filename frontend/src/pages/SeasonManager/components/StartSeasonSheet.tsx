import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { seasonApi } from '@/services/api';
import { SeasonStatus, Visibility } from '@types';
import { FullSheet, mainButton, Section } from '@/components/manager/ui';
import { useSeason } from '../workspace';
import VisibilityChoice from './VisibilityChoice';

/** The season starts, and in the same step the manager says who can see it. */
export default function StartSeasonSheet({ onClose }: { onClose: () => void }) {
	const { t } = useTranslation();
	const { season, patchSeason } = useSeason();
	// Every season starts unlisted, which nobody chose; only a published one was a decision.
	const [visibility, setVisibility] = useState<Visibility | null>(season.visibility === Visibility.PUBLIC ? season.visibility : null);
	const [busy, setBusy] = useState(false);

	const start = async () => {
		if (!visibility) return;
		setBusy(true);
		try {
			const res = await seasonApi.update(season.id, { status: SeasonStatus.ACTIVE, visibility });
			patchSeason(res.data);
			toast.success(t('seasonHub.start.done'));
			onClose();
		} catch (err) {
			toast.error((err as AxiosError<{ error: string }>).response?.data?.error || t('seasonManagement.publish.error'));
			setBusy(false);
		}
	};

	return (
		<FullSheet title={t('seasonChecklist.steps.start.title')} onClose={onClose}>
			<div className="flex flex-col gap-[22px]">
				<p>{t('seasonHub.start.intro')}</p>
				<Section title={t('seasonHub.settings.whoSees')}>
					<VisibilityChoice value={visibility} onChange={setVisibility} disabled={busy} />
				</Section>
				<div className="flex flex-col gap-2">
					<button type="button" disabled={!visibility || busy} onClick={() => void start()} className={`${mainButton} min-h-[54px] text-[17px]`}>
						{t(visibility ? 'seasonHub.start.action' : 'seasonHub.start.pickFirst')}
					</button>
					<p className="text-center text-sm text-subtle-foreground">{t('seasonHub.start.note')}</p>
				</div>
			</div>
		</FullSheet>
	);
}
