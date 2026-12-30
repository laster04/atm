import i18n, { type LanguageDetectorModule } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { DEFAULT_LANGUAGE, LANGUAGES, languageOf } from './languages';
import { languageAt } from './localized';

const STORAGE_KEY = 'i18nextLng';

/** A visitor downloads only the languages they use. */
const LOADERS: Record<string, () => Promise<{ default: Record<string, unknown> }>> = {
	cs: () => import('./locales/cs.json'),
	en: () => import('./locales/en.json'),
	sk: () => import('./locales/sk.json'),
	pl: () => import('./locales/pl.json'),
	de: () => import('./locales/de.json'),
};

const stored = (): string | null => {
	try {
		return localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
};

/**
 * An address written in one language opens in it. Otherwise ?lang=xx first
 * (how a language is checked before launch), then the choice remembered from an
 * earlier visit, then the browser's languages, but only live ones: a Slovak
 * browser does not get Slovak before it is checked.
 */
const detector: LanguageDetectorModule = {
	type: 'languageDetector',
	detect: () => {
		const written = languageAt(window.location.pathname);
		if (written) return written;
		const asked = languageOf(new URLSearchParams(window.location.search).get('lang'));
		if (asked) return asked.code;
		const remembered = languageOf(stored());
		if (remembered) return remembered.code;
		// Set by the server for a visitor who asks for no language, such as a
		// search engine (seo.mjs).
		const served = languageOf(document.documentElement.dataset.lang);
		if (served) return served.code;
		for (const tag of navigator.languages ?? [navigator.language]) {
			const language = languageOf(tag);
			if (language?.live) return language.code;
		}
		return DEFAULT_LANGUAGE;
	},
	cacheUserLanguage: (lng: string) => {
		try {
			localStorage.setItem(STORAGE_KEY, lng);
		} catch {
			// Private mode: the choice simply is not remembered.
		}
	},
};

/** Loads a language's texts the first time it is needed. */
async function loadLanguage(lng: string): Promise<void> {
	const code = languageOf(lng)?.code;
	if (!code || i18n.hasResourceBundle(code, 'translation')) return;
	const loader = LOADERS[code];
	if (!loader) return;
	const module = await loader();
	i18n.addResourceBundle(code, 'translation', module.default, true, true);
}

i18n
  .use(detector)
  .use(initReactI18next)
  .init({
    // Every language is added on demand by loadLanguage.
    resources: {},
    partialBundledLanguages: true,
    supportedLngs: LANGUAGES.map((language) => language.code),
    fallbackLng: Object.fromEntries([
      ...LANGUAGES.map((language) => [language.code, language.fallback]),
      ['default', [DEFAULT_LANGUAGE]],
    ]),
    interpolation: {
      escapeValue: false
    },
    // Re-render once a language loaded on demand arrives.
    react: { bindI18nStore: 'added' },
  });

/**
 * Loads a language for use, and then, without waiting, the ones its missing
 * texts are looked up in.
 */
async function prepare(lng: string): Promise<void> {
  try {
    await loadLanguage(lng);
  } finally {
    languageOf(lng)?.fallback.forEach((code) => void loadLanguage(code).catch(() => undefined));
  }
}

/** Settled once the app can be shown in the visitor's language. */
export const languageReady = prepare(i18n.language);

/** Switches the app over once the new texts are here, so no one sees the names of the texts instead. */
export async function changeLanguage(lng: string): Promise<void> {
  await prepare(lng);
  await i18n.changeLanguage(lng);
}

// ?lang= has done its job once the choice is remembered; leaving it in the
// address would undo a later pick from the menu on the next reload.
const params = new URLSearchParams(window.location.search);
if (params.has('lang')) {
  params.delete('lang');
  const search = params.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
}
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});
document.documentElement.lang = i18n.language;

export default i18n;
