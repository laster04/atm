import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSwitchLanguage } from '@/hooks/useSwitchLanguage';
import { menuLanguages } from '@/i18n/languages';
import { localizedPath, translatedPath } from '@/i18n/localized';
import logoImage from '@/assets/logo.webp';
import { openCookieSettings } from '@/components/CookieConsent';
import { COMPANY, phoneHref } from '@/content/company';

const COLUMNS = [
	{
		key: 'public.footer.competitions',
		links: [
			{ to: '/leagues', key: 'public.nav.leagues' },
			{ to: '/seasons', key: 'public.nav.seasons' },
			{ to: '/tournaments', key: 'public.nav.tournaments' },
		],
	},
	{
		key: 'public.footer.statistics',
		links: [
			{ to: '/stats', key: 'public.nav.stats' },
			{ to: '/players', key: 'public.nav.players' },
			{ to: '/teams', key: 'public.nav.teams' },
		],
	},
	{
		key: 'public.footer.project',
		links: [
			{ to: '/about', key: 'public.nav.about' },
			{ to: '/games', key: 'public.nav.games' },
			{ to: '/docs', key: 'public.nav.docs' },
			{ to: '/updates', key: 'public.nav.updates' },
			{ to: '/contact', key: 'public.nav.contact' },
		],
	},
];

export default function PublicFooter() {
	const { t, i18n } = useTranslation();
	const { pathname } = useLocation();
	const switchLanguage = useSwitchLanguage();
	const columns = [
		...COLUMNS,
		{
			key: 'organisers.footer',
			links: [
				{ to: localizedPath('forLeagues', i18n.language), key: 'organisers.leagues.nav' },
				{ to: localizedPath('forTournaments', i18n.language), key: 'organisers.tournaments.nav' },
			],
		},
	];

	return (
		<footer className="bg-navy text-white">
			<div className="mx-auto flex max-w-[1600px] flex-col gap-8 px-4 py-10 sm:px-8">
				<div className="flex flex-col gap-8 sm:flex-row sm:gap-16">
					<div className="flex max-w-sm flex-col gap-3">
						{/* The mark is drawn for light surfaces; on navy it is flattened to white
					    rather than sat in a white chip. */}
					<img
						src={logoImage}
						alt="ATM"
						width={60}
						height={36}
						className="h-9 w-auto self-start"
						style={{ filter: 'brightness(0) invert(1)' }}
					/>
						<p className="text-[13px] leading-relaxed text-white/60">{t('public.footer.blurb')}</p>
					</div>
					{columns.map((column) => (
						<div key={column.key} className="flex flex-col gap-2.5">
							<div className="text-[11px] font-bold uppercase tracking-wider text-white/60">
								{t(column.key)}
							</div>
							{column.links.map((link) => (
								<Link key={link.to} to={link.to} className="text-[13px] text-white/80 hover:text-white">
									{t(link.key)}
								</Link>
							))}
						</div>
					))}
				</div>
				<div className="flex flex-col gap-x-4 gap-y-1 border-t border-white/10 pt-6 text-[13px] text-white/80 sm:flex-row sm:flex-wrap">
					<span>{COMPANY.name}, {t('company.fields.ico')} {COMPANY.ico}</span>
					<span>{COMPANY.street}, {COMPANY.city}</span>
					{COMPANY.email && <a href={`mailto:${COMPANY.email}`} className="hover:text-white">{COMPANY.email}</a>}
					{COMPANY.phone && <a href={phoneHref(COMPANY.phone)} className="hover:text-white">{COMPANY.phone}</a>}
				</div>
				<div className="flex flex-col gap-2 text-xs text-white/60 sm:flex-row sm:items-center">
					<span className="flex-1">© {new Date().getFullYear()} {t('landing.footer')}</span>
					<span className="flex flex-wrap gap-3">
						<Link to={localizedPath('company', i18n.language)} className="self-start hover:text-white/80">
							{t('company.nav')}
						</Link>
						<Link to="/privacy" className="self-start hover:text-white/80">
							{t('privacy.footerLink')}
						</Link>
						<Link to="/terms" className="self-start hover:text-white/80">
							{t('terms.footerLink')}
						</Link>
						<button type="button" onClick={openCookieSettings} className="min-h-0 self-start text-xs font-normal hover:text-white/80">
							{t('cookieConsent.settings')}
						</button>
						{menuLanguages(i18n.language).filter((language) => language.code !== i18n.language).map((language) => {
							const path = translatedPath(pathname, language.code);
							const props = { lang: language.code, className: 'min-h-0 self-start text-xs font-normal hover:text-white/80' };
							// A link where the page has an address in that language, so search engines can follow it.
							return path ? (
								<Link key={language.code} {...props} to={path} hrefLang={language.code} replace onClick={(event) => { event.preventDefault(); switchLanguage(language.code); }}>
									{language.label}
								</Link>
							) : (
								<button key={language.code} {...props} type="button" onClick={() => switchLanguage(language.code)}>
									{language.label}
								</button>
							);
						})}
					</span>
				</div>
			</div>
		</footer>
	);
}
