import type { Plugin } from 'vite'
import { LANGUAGES } from './src/i18n/languages'
import cs from './src/i18n/locales/cs.json'
import en from './src/i18n/locales/en.json'
import sk from './src/i18n/locales/sk.json'
import pl from './src/i18n/locales/pl.json'
import de from './src/i18n/locales/de.json'

const LOCALES: Record<string, typeof en> = { cs, en, sk, pl, de } as never

/** count_one, count_few, ... as { one, few, ... }. */
const forms = (texts: object) => Object.fromEntries(
  Object.entries(texts).filter(([key]) => key.startsWith('count_')).map(([key, text]) => [key.slice('count_'.length), text])
)

/** Hands server.mjs the few translated texts it writes into season pages (seo.mjs). */
export function seoTexts(): Plugin {
  return {
    name: 'atm-seo-texts',
    apply: 'build',
    generateBundle() {
      const texts = Object.fromEntries(LANGUAGES.map(({ code, live, locale }) => {
        const all = LOCALES[code]
        return [code, {
          live,
          locale,
          ...all.seasonDetail.seo,
          sports: Object.fromEntries(Object.entries(all.sports).filter(([, name]) => typeof name === 'string')),
          teams: forms(all.public.teams),
          games: forms(all.public.games),
          home: all.public.nav.home,
          seasons: all.public.seasons.title,
        }]
      }))
      this.emitFile({ type: 'asset', fileName: 'seo.json', source: JSON.stringify(texts) })
    },
  }
}
