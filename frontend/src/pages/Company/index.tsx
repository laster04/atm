import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { CompanyDetails, PublicHero } from '@/components/public';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { localizedPath } from '@/i18n/localized';

const TOPICS = ['prices', 'delivery', 'complaints', 'withdrawal'] as const;

/**
 * Who runs ATM, and how prices, complaints and withdrawal work for paid plans.
 * It explains the terms of service and must not promise anything they do not.
 */
export default function CompanyScreen() {
	const { t, i18n } = useTranslation();
	useDocumentTitle([t('company.title')]);

	const link = 'font-semibold text-primary hover:underline';
	const links = {
		pricing: <Link to={`${localizedPath('home', i18n.language)}#cenik`} className={link} />,
		contact: <Link to="/contact" className={link} />,
		terms: <Link to="/terms" className={link} />,
	};

	return (
		<>
			<PublicHero
				title={t('company.title')}
				subtitle={t('company.subtitle')}
				crumbs={[{ label: t('public.nav.home'), to: '/' }, { label: t('company.title') }]}
			/>

			<div className="mx-auto grid max-w-[1080px] gap-6 px-4 py-6 sm:px-8 sm:py-8 lg:grid-cols-2 lg:items-start">
				<section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
					<h2 className="text-xl font-bold">{t('company.detailsTitle')}</h2>
					<CompanyDetails />
					<Link
						to="/contact"
						className="flex h-11 items-center self-start rounded-xl bg-navy px-5 text-sm font-bold text-white transition-opacity hover:opacity-90"
					>
						{t('company.write')}
					</Link>
				</section>

				<section className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
					<h2 className="text-xl font-bold">{t('company.paymentsTitle')}</h2>
					{TOPICS.map((topic) => (
						<div key={topic} className="flex flex-col gap-1">
							<h3 className="text-[15px] font-bold">{t(`company.payments.${topic}.title`)}</h3>
							<p className="text-[15px] leading-relaxed">
								<Trans i18nKey={`company.payments.${topic}.text`} components={links} />
							</p>
						</div>
					))}
				</section>
			</div>
		</>
	);
}
