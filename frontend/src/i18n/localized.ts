import { LANGUAGES } from './languages';

/**
 * Pages with an address of their own in each language, so that search engines
 * can offer each to the people who read it. Every other page has one address
 * and follows the visitor's language.
 *
 * Shared by the app's routes, the sitemap and the web server (seoTexts.ts).
 */
const ADDRESSES = {
	home: { cs: '/', sk: '/sk', de: '/de', en: '/en', pl: '/pl' },
	forLeagues: {
		cs: '/sprava-ligy',
		sk: '/sk/sprava-ligy',
		de: '/de/liga-verwalten',
		en: '/en/run-a-league',
		pl: '/pl/zarzadzanie-liga',
	},
	forTournaments: {
		cs: '/poradani-turnaje',
		sk: '/sk/organizacia-turnaja',
		de: '/de/turnier-organisieren',
		en: '/en/run-a-tournament',
		pl: '/pl/organizacja-turnieju',
	},
	// The German one is the "Impressum" people there look for by that name.
	company: { cs: '/provozovatel', sk: '/sk/prevadzkovatel', de: '/de/impressum', en: '/en/company', pl: '/pl/dane-firmy' },
} as const;

export type LocalizedPage = keyof typeof ADDRESSES;

/** Only live languages: one waiting for its check has no public address yet. */
export const LOCALIZED = Object.fromEntries(
	Object.entries(ADDRESSES).map(([page, paths]) => [
		page,
		Object.fromEntries(Object.entries(paths).filter(([code]) => LANGUAGES.some((language) => language.code === code && language.live))),
	]),
) as Record<LocalizedPage, Record<string, string>>;

const at = new Map(
	Object.entries(LOCALIZED).flatMap(([page, paths]) =>
		Object.entries(paths).map(([language, path]) => [path, { page: page as LocalizedPage, language }] as const)),
);

const find = (pathname: string) => at.get(pathname.replace(/\/+$/, '').toLowerCase() || '/');

/** The language an address is written in; none for "/", which follows the visitor. */
export const languageAt = (pathname: string): string | undefined => {
	const found = find(pathname);
	return found && pathname !== '/' ? found.language : undefined;
};

/** A page's address in a language, or in English for one that has none. */
export const localizedPath = (page: LocalizedPage, language: string): string => LOCALIZED[page][language] ?? LOCALIZED[page].en;

/** The same page in another language, when the page at this address has one. */
export const translatedPath = (pathname: string, language: string): string | undefined => {
	const found = find(pathname);
	return found && localizedPath(found.page, language);
};
