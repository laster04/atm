import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CircleHelp, Code2, Globe, Send } from 'lucide-react';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { seasonApi } from '@/services/api';
import { SeasonStatus, Visibility, type Season } from '@types';
import { InitialsMark } from '@/components/manager/ManagerFrame';
import { card, IconRow, lineButton, rows, Section } from '@/components/manager/ui';
import ConfirmDialog from '@/pages/Admin/components/list/ConfirmDialog';
import { formatSeasonDate } from '@/utils/date';
import { isPlayed, teamsReport } from '../seasonGames';
import { useSeason } from '../workspace';
import LeaguePlanCard from './LeaguePlanCard';
import Shell, { TabHeader, viewPath } from './Shell';
import VisibilityChoice from './VisibilityChoice';

/** How the season is set up: who sees it, how results are settled, its plan and its end. */
export default function SettingsTab() {
	const { t, i18n } = useTranslation();
	const { season, games, archived, patchSeason } = useSeason();
	const [saving, setSaving] = useState(false);
	const [ending, setEnding] = useState(false);

	const save = async (changes: Partial<Season>, error: string) => {
		setSaving(true);
		try {
			const res = await seasonApi.update(season.id, changes);
			patchSeason(res.data);
		} catch (err) {
			toast.error((err as AxiosError<{ error: string }>).response?.data?.error || error);
			throw err;
		} finally {
			setSaving(false);
		}
	};
	const quietly = (request: Promise<void>) => void request.catch(() => undefined);

	// Seasons created before the option existed confirm agreed results too.
	const autoConfirm = season.autoConfirmAgreed !== false;
	const left = games.filter((game) => !isPlayed(game) && game.status !== 'CANCELLED').length;
	const days = `${formatSeasonDate(season.startDate, i18n.language)} – ${formatSeasonDate(season.endDate, i18n.language)}`;

	return (
		<Shell tab="settings" replace header={<TabHeader title={t('seasonHub.nav.settings')} />}>
			<div className="flex flex-col gap-[22px]">
				<div className={`${card} flex items-center gap-3.5 p-4`}>
					<span className="overflow-hidden rounded-lg border border-border"><InitialsMark name={season.league?.name ?? season.name} size={58} /></span>
					<div className="min-w-0">
						<h2 className="text-xl font-extrabold leading-tight tracking-tight">{season.league?.name ?? season.name}</h2>
						{season.league && <p className="text-sm text-subtle-foreground">{season.name}</p>}
						<p className="text-sm text-subtle-foreground">{days}</p>
					</div>
				</div>

				{!archived && (
					<Section title={t('seasonHub.settings.whoSees')}>
						<VisibilityChoice
							value={season.visibility ?? Visibility.PUBLIC}
							disabled={saving}
							onChange={(visibility) => {
								if (visibility !== season.visibility) quietly(save({ visibility }, t('seasonManagement.visibility.error')));
							}}
						/>
					</Section>
				)}

				{!archived && teamsReport(season.league?.sportType) && (
					<Section title={t('resultClaim.setting.title')}>
						<button
							type="button"
							role="switch"
							aria-checked={autoConfirm}
							disabled={saving}
							onClick={() => quietly(save({ autoConfirmAgreed: !autoConfirm }, t('resultClaim.setting.saveError')))}
							className={`${card} flex w-full items-center gap-3.5 p-3.5 text-left disabled:opacity-60`}
						>
							<span className="flex min-w-0 flex-1 flex-col">
								<span className="text-base font-bold">{t('seasonHub.settings.autoConfirm')}</span>
								<span className="text-sm text-subtle-foreground">{t(autoConfirm ? 'resultClaim.setting.on' : 'resultClaim.setting.off')}</span>
							</span>
							<span className={`flex h-8 w-[52px] shrink-0 rounded-full p-1 ${autoConfirm ? 'justify-end bg-[color:var(--team)]' : 'bg-slate-500'}`} aria-hidden>
								<span className="size-6 rounded-full bg-white" />
							</span>
						</button>
					</Section>
				)}

				<LeaguePlanCard season={season} onSeasonChange={patchSeason} />

				<Section title={t('seasonHub.settings.web')}>
					<div className={rows}>
						<IconRow icon={Globe} title={t('seasonHub.quick.publicPage')} text={t('seasonHub.settings.publicPageHint')} to={`/season-detail/${season.id}`} />
						<IconRow icon={Code2} title={t('embedPanel.title')} text={t('embedPanel.hint')} to={viewPath(season.id, 'settings', 'web')} />
					</div>
				</Section>

				<Section title={t('teamHub.team.support')}>
					<div className={rows}>
						<IconRow icon={CircleHelp} title={t('teamHub.team.guide')} text={t('seasonHub.settings.guideHint')} to="/docs/sprava-sezony" />
						<IconRow icon={Send} title={t('teamHub.team.contact')} text={t('teamHub.team.contactHint')} to="/contact" />
					</div>
				</Section>

				{!archived && (
					<Section title={t(season.status === SeasonStatus.DRAFT ? 'seasonChecklist.steps.start.title' : 'seasonHub.settings.end')}>
						<div className={`${card} flex items-center gap-3 p-3.5`}>
							<div className="min-w-0 flex-1">
								<p className="font-bold">{t(`seasonHub.settings.lifecycle.${season.status}`)}</p>
								<p className="text-sm text-subtle-foreground">
									{season.status === SeasonStatus.ACTIVE && left > 0 && `${t('seasonHub.settings.gamesLeft', { count: left })} `}
									{t(`seasonHub.settings.lifecycle.${season.status}Hint`)}
								</p>
							</div>
							{season.status === SeasonStatus.DRAFT && (
								<Link to={viewPath(season.id, 'home', 'start')} className={`${lineButton} shrink-0`}>{t('seasonHub.settings.start')}</Link>
							)}
							{season.status === SeasonStatus.ACTIVE && (
								<button type="button" onClick={() => setEnding(true)} className={`${lineButton} shrink-0`}>{t('seasonHub.settings.finish')}</button>
							)}
						</div>
					</Section>
				)}
			</div>

			{ending && (
				<ConfirmDialog
					title={t('seasonHub.settings.finishTitle')}
					description={[left > 0 && t('seasonHub.settings.gamesLeft', { count: left }), t('seasonHub.settings.finishText')].filter(Boolean).join(' ')}
					confirmLabel={t('seasonHub.settings.finish')}
					onConfirm={() => save({ status: SeasonStatus.COMPLETED }, t('seasonManagement.publish.error'))}
					onClose={() => setEnding(false)}
				/>
			)}
		</Shell>
	);
}
