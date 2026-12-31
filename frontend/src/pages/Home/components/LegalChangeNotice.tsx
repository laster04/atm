import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LEGAL_CHANGE_FROM, legalChangeState } from '@/content/legalChange';
import { formatLongDate } from '@/utils/date';

/** The announcement the terms promise, in the app, from the day it is set until the change takes effect. */
export default function LegalChangeNotice() {
	const { t, i18n } = useTranslation();
	if (!LEGAL_CHANGE_FROM || legalChangeState() !== 'announced') return null;

	return (
		<section className="flex flex-col gap-1.5 rounded-2xl border border-brand/50 bg-brand/10 px-5 py-4">
			<h2 className="text-[15px] font-bold">
				{t('legal.change.dashboardTitle', { date: formatLongDate(LEGAL_CHANGE_FROM, i18n.language) })}
			</h2>
			<p className="text-[13.5px] leading-relaxed">{t('legal.change.dashboardText')}</p>
			<div className="flex flex-wrap gap-x-4 gap-y-1">
				<Link to="/terms" className="text-[13px] font-semibold text-primary hover:underline">{t('terms.title')}</Link>
				<Link to="/privacy" className="text-[13px] font-semibold text-primary hover:underline">{t('privacy.title')}</Link>
			</div>
		</section>
	);
}
