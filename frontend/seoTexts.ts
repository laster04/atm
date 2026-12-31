import type { Plugin } from 'vite'
import { LANGUAGES } from './src/i18n/languages'
import { LOCALIZED } from './src/i18n/localized'
import { PAGES, SEO, type SeoTexts } from './src/i18n/seo'
import { HERO_BY_SPORT } from './src/components/public/hero'
import { DEFAULT_SLUG, PUBLISHED } from './src/content/docs/index'
import cs from './src/i18n/locales/cs.json'
import en from './src/i18n/locales/en.json'
import sk from './src/i18n/locales/sk.json'
import pl from './src/i18n/locales/pl.json'
import de from './src/i18n/locales/de.json'

const LOCALES: Record<string, typeof en> = { cs, en, sk, pl, de } as never

/** The page of each kind of record (seoRecords.mjs), as src/App.tsx loads it. */
const RECORD_PAGES = {
  league: 'LeagueDetail/index.ts',
  season: 'SeasonDetail/index.ts',
  team: 'TeamDetail/index.ts',
  game: 'GameDetail/Screen.tsx',
  series: 'Tournaments/SeriesDetail.tsx',
  tournament: 'TournamentDetail/index.ts',
  tournamentGame: 'TournamentGameDetail/Screen.tsx',
}

/** count_one, count_few, ... as { one, few, ... }. */
const forms = (texts: object) => Object.fromEntries(
  Object.entries(texts).filter(([key]) => key.startsWith('count_')).map(([key, text]) => [key.slice('count_'.length), text])
)

/**
 * Hands the web server what it writes into the pages, as dist/seo.json: the
 * texts for search engines (src/i18n/seo.ts), the few names they share with the
 * app, the titles of the help articles, the photographs behind the headings,
 * and the files with the code of each record's page, which the browser would
 * otherwise find only once the app runs.
 */
export function seoTexts(): Plugin {
  return {
    name: 'atm-seo-texts',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.values(bundle).filter((file) => file.type === 'chunk')
      const texts = Object.fromEntries(LANGUAGES.map(({ code, live, locale, content }) => {
        const all = LOCALES[code]
        return [code, {
          live,
          locale,
          // The app cannot start without it, so the page asks for it at once.
          file: files.find((file) => file.facadeModuleId?.endsWith(`/locales/${code}.json`))?.fileName,
          ...(SEO as Record<string, SeoTexts>)[code],
          nav: {
            ...all.public.nav,
            roadmap: all.public.updates.roadmap,
            privacy: all.privacy.title,
            terms: all.terms.title,
            forLeagues: all.organisers.leagues.nav,
            forTournaments: all.organisers.tournaments.nav,
            company: all.company.nav,
          },
          sports: Object.fromEntries(Object.entries(all.sports).filter(([, name]) => typeof name === 'string')),
          teams: forms(all.public.teams),
          games: forms(all.public.games),
          docs: Object.fromEntries(PUBLISHED.map((article) => {
            const { title, summary } = article.content[content]
            return [article.slug, { title, summary }]
          })),
        }]
      }))
      const withImports = (name: string, seen = new Set<string>()): Set<string> => {
        const file = files.find((file) => file.fileName === name)
        if (file && !seen.has(name)) {
          seen.add(name)
          file.imports.forEach((other) => withImports(other, seen))
        }
        return seen
      }
      const app = withImports(files.find((file) => file.facadeModuleId?.endsWith('/index.html'))?.fileName ?? '')
      const code = Object.fromEntries(Object.entries(RECORD_PAGES).map(([kind, page]) => {
        const file = files.find((file) => file.facadeModuleId?.endsWith(`/src/pages/${page}`))
        if (!file) this.error(`No code found for src/pages/${page}`)
        return [kind, [...withImports(file.fileName)].filter((name) => !app.has(name))]
      }))
      const articles = PUBLISHED.map((article) => article.slug)
      this.emitFile({ type: 'asset', fileName: 'seo.json', source: JSON.stringify({ pages: PAGES, localized: LOCALIZED, articles, firstArticle: DEFAULT_SLUG, heroes: HERO_BY_SPORT, code, texts }) })
    },
  }
}
