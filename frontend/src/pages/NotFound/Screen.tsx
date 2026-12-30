import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PublicHero } from '@/components/public';
import { localizedPath } from '@/i18n/localized';

/** Any address the app has no page for; the server answers it with 404 (seo.mjs). */
export default function NotFoundScreen() {
	const { t, i18n } = useTranslation();
	useDocumentTitle([t('public.notFound.title')]);

	return (
		<PublicHero
			title={t('public.notFound.title')}
			subtitle={t('public.notFound.text')}
			actions={
				<>
					<Link to={localizedPath('home', i18n.language)} className="flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-ink transition-opacity hover:opacity-90">
						{t('public.notFound.home')}
					</Link>
					<Link to="/leagues" className="flex h-11 items-center rounded-xl border border-white/40 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10">
						{t('public.notFound.leagues')}
					</Link>
				</>
			}
		/>
	);
}
