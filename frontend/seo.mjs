import { RECORDS, fill } from './seoRecords.mjs'

/**
 * Every page as it leaves the server, before the app takes over.
 *
 * The app is drawn by JavaScript, which many search engines and link previews
 * do not run, so a public page's title, description, picture and address are
 * written into it here, in the visitor's language. What a page says is in
 * src/i18n/seo.ts (texts) and seoRecords.mjs (records). Much of it comes from
 * people, so every value is escaped.
 *
 * A league, season, team, game, player or tournament has one public address
 * (backend services/addresses). A request for any other - an old link with an
 * id, a name from before a rename - is sent there for good, so links, printed
 * codes and search results keep working.
 *
 * An address that is no page of the app answers 404, with the app inside to
 * say so. Before, every made-up address was a copy of the home page.
 */

const RECORD_PATH = /^\/(?:(?:leagues|season-detail|teams|players|games|tournaments|tournament)\/[^/]+|(?:leagues|tournaments)\/[^/]+\/[^/]+|tournament\/games\/[^/]+)$/i
// The pages behind a sign-in or a private link; src/App.tsx has them all. One
// missing here still works, only its answer says 404.
const PRIVATE_PATH = /^\/(?:(?:dashboard|forgot-password)$|(?:activate|reset-password|invite|dochazka|zapis|prihlaska)\/.|(?:admin|season-management|team-management|tournament-management)(?:\/|$))/i
const HAS_ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const RECORD_FRESH_MS = 5 * 60_000
// Short, and never stale: a record just hidden must soon be out of reach.
const ADDRESS_FRESH_MS = 60_000
const WAIT_MS = 1500

const escapeHtml = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// Inside a <script>, only "<" could end it early.
const jsonForScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c')

const asksForLanguage = (request) => !['', '*'].includes((request.headers['accept-language'] ?? '').trim())

/**
 * The language of a page: ?lang=, then what the visitor's browser asks for.
 * Search engines ask for none and get Czech, the language of the competitions.
 */
export function languageFor(request, texts) {
  const asked = new URL(request.url, 'http://localhost').searchParams.get('lang')?.toLowerCase()
  if (asked && Object.hasOwn(texts, asked)) return asked
  if (!asksForLanguage(request)) return 'cs'
  const wanted = request.headers['accept-language'].split(',').map((part) => {
    const [tag, ...parameters] = part.trim().split(';')
    const weight = parameters.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean)
    return { code: tag.toLowerCase().split('-')[0], weight: weight === undefined ? 1 : Number(weight) }
  }).sort((a, b) => b.weight - a.weight)
  return wanted.find(({ code }) => Object.hasOwn(texts, code) && texts[code].live)?.code ?? 'en'
}

// data-lang tells the app which language to open in when the visitor asked for none.
const withLanguage = (html, language, negotiated) =>
  html.replace(/(<html [^>]*?)lang="[^"]*"/, (_, before) => `${before}lang="${language}"${negotiated ? '' : ` data-lang="${language}"`}`)

// Tells the app which record its first address belongs to, so it need not ask.
const withRecord = (html, { id, path }) =>
  html.replace('<html ', () => `<html data-address="${escapeHtml(path)}" data-record="${escapeHtml(id)}" `)

// The part of the record the app draws before the API answers. Last in the
// page: the files and the photograph are asked for first.
const withFirstView = (html, first) =>
  first ? html.replace('</body>', () => `  <script type="application/json" id="first-view">${jsonForScript(first)}</script>\n  </body>`) : html

const NOINDEX = '<meta name="robots" content="noindex" data-seo />'
const hidden = (html) => html.replace('</head>', () => `  ${NOINDEX}\n  </head>`)

/**
 * The photograph behind the page's heading, asked for early: it is the largest
 * thing on the page and the app would find it only once it runs. The app's own
 * files still go first; giving the photograph priority only slowed them. `sport` is null
 * on a page about no sport in particular, and missing where there is no
 * photograph; `wideOnly` marks the home page, which shows none on a phone. The widths are those of the app (components/public/PublicHero.tsx).
 */
function heroLinks({ sport, wideOnly }, heroes) {
  const name = sport === undefined ? undefined : heroes[sport ?? 'HOCKEY']
  if (!name) return []
  const link = (file, media) => `<link rel="preload" as="image" type="image/webp" href="/images/hero/${file}.webp" media="${media}" />`
  return [...(wideOnly ? [] : [link(`${name}-sm`, '(max-width: 640px)')]), link(name, '(min-width: 640.02px)')]
}

/**
 * The page with its title and the rest written in. The app removes everything
 * marked data-seo once the visitor moves on, and keeps the title until then
 * (src/utils/servedPage.ts).
 */
function written(html, head, { path, language, text, site, heroes, negotiated, code = [] }) {
  const address = `${site}${path}`
  const title = `${head.title} | ATM`
  const image = head.image && /^https:\/\//.test(head.image) ? head.image : `${site}/logo-full.png`
  // The home page has no way leading to it.
  const crumbs = head.crumbs ? [{ name: text.nav.home, path: head.home ?? '/' }, ...head.crumbs, { name: head.name ?? head.heading, path }] : []
  const schemas = [
    crumbs.length > 0 && {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: `${site}${crumb.path}` })),
    },
    ...(head.schemas ?? []),
  ].filter(Boolean)
  const meta = (attribute, key, value) => `<meta ${attribute}="${key}" content="${escapeHtml(value)}" data-seo />`
  const tags = [
    ...[text.file, ...code].filter(Boolean).map((file) => `<link rel="modulepreload" crossorigin href="/${file}" />`),
    ...heroLinks(head, heroes),
    meta('name', 'description', head.description),
    ...(head.indexed === false ? [NOINDEX] : []),
    `<link rel="canonical" href="${escapeHtml(address)}" data-seo />`,
    ...Object.entries(head.languages ?? {}).map(([code, other]) => `<link rel="alternate" hreflang="${code}" href="${site}${other}" data-seo />`),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'ATM'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', head.description),
    meta('property', 'og:url', address),
    meta('property', 'og:image', image),
    meta('property', 'og:locale', text.locale.replace('-', '_')),
    meta('name', 'twitter:card', 'summary'),
    ...schemas.map((schema) => `<script type="application/ld+json" data-seo>${jsonForScript(schema)}</script>`),
  ].join('\n    ')
  const links = (head.links ?? []).map((link) => `<li><a href="${escapeHtml(link.path)}">${escapeHtml(link.name)}</a></li>`).join('')
  const plain = `<noscript><h1>${escapeHtml(head.heading)}</h1><p>${escapeHtml(head.description)}</p>${links && `<ul>${links}</ul>`}</noscript>`

  return withLanguage(html, language, negotiated)
    .replace(/<title>[^<]*<\/title>/, () => `<title data-language="${language}">${escapeHtml(title)}</title>`)
    .replace('</head>', () => `  ${tags}\n  </head>`)
    .replace('<div id="root"></div>', (root) => `${root}\n    ${plain}`)
}

/** Pages whose heading stands on a plain band, or has none: no photograph to ask for. */
const WITHOUT_HERO = ['login', 'register', 'leagues', 'seasons', 'teams', 'games', 'tournaments', 'stats', 'players']

/** The pages that are the same for everyone, and the help articles. */
function fixedPages({ pages, localized, articles, firstArticle, texts, site }) {
  const sections = ['/leagues', '/seasons', '/teams', '/games', '/tournaments', '/stats', '/docs', '/about', '/contact']
  // How Google learns the site's name, which a result shows above the title.
  const siteSchemas = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'ATM online', alternateName: ['ATM', 'Amateur Team Manager'], url: `${site}/` },
    { '@context': 'https://schema.org', '@type': 'Organization', name: 'ATM online', url: `${site}/`, logo: `${site}/pwa/icon-512.png` },
  ]

  const versions = new Map(Object.entries(localized).flatMap(([key, paths]) =>
    Object.entries(paths).map(([language, path]) => [path, { key, language, paths }])))

  /** A page with an address in each language. "/" is the one that follows the visitor. */
  const version = ({ key, paths }, pathname, language) => {
    const text = texts[language]
    const { title, description } = text.pages[key]
    const isHome = key === 'home'
    const home = localized.home[language] ?? '/'
    const others = Object.keys(localized).filter((other) => other !== key).map((other) => ({ path: localized[other][language] ?? localized[other].en, name: text.nav[other] }))
    return {
      path: pathname,
      head: {
        title, description, heading: title, sport: null, wideOnly: isHome, name: text.nav[key], home, crumbs: isHome ? null : [],
        // For everyone else: the address that follows the visitor, or English.
        languages: { ...paths, 'x-default': isHome ? '/' : paths.en },
        links: [...others, ...(isHome ? sections.map((path) => ({ path, name: text.nav[path.slice(1)] })) : [])],
        schemas: pathname === '/' ? siteSchemas : [],
      },
    }
  }

  /** The language an address is written in, if it is written in one. */
  const languageAt = (pathname) => pathname === '/' ? undefined : versions.get(pathname)?.language

  const at = (pathname, language) => {
    if (versions.has(pathname)) return version(versions.get(pathname), pathname, language)
    const text = texts[language]
    const key = Object.hasOwn(pages, pathname) ? pages[pathname] : null
    if (key) {
      const { title, description } = text.pages[key]
      return { path: pathname, head: { title, description, heading: title, sport: WITHOUT_HERO.includes(key) ? undefined : null, name: text.nav[key], crumbs: [] } }
    }
    const slug = pathname === '/docs' ? firstArticle : /^\/docs\/([^/]+)$/.exec(pathname)?.[1]
    if (!slug || !articles.includes(slug)) return null
    const article = text.docs[slug]
    return {
      // /docs opens the first article, so that is where it belongs.
      path: `/docs/${slug}`,
      head: {
        title: fill(text.docsTitle, { title: article.title }), description: article.summary, heading: article.title, sport: null,
        crumbs: [{ name: text.nav.docs, path: '/docs' }],
        links: articles.filter((other) => other !== slug).map((other) => ({ path: `/docs/${other}`, name: text.docs[other].title })),
      },
    }
  }

  return { at, languageAt }
}

/**
 * Remembers answers by key for a while. With `stale`, an older one is still
 * given at once and refreshed behind the visitor's back; without it the
 * visitor waits for the new one.
 */
function remembering(load, { freshMs, keep, stale = false }) {
  const known = new Map()
  return (key) => {
    const entry = known.get(key)
    if (entry && Date.now() - entry.at < freshMs) return entry.answer
    if (entry?.loading) return (stale && entry.answer) || entry.loading
    const loading = load(key)
    known.delete(key)
    known.set(key, { ...entry, at: entry?.at ?? 0, loading })
    if (known.size > keep) known.delete(known.keys().next().value)
    loading.then(
      (answer) => known.set(key, { answer: Promise.resolve(answer), at: Date.now() }),
      () => { if (entry) known.set(key, { ...entry, loading: undefined }); else known.delete(key) },
    )
    return (stale && entry?.answer) || loading
  }
}

/**
 * Answers a request for a page with `{ status, html }`, or `{ location }` to
 * redirect to. `seo` is dist/seo.json, written by seoTexts.ts.
 */
export function pageServer({ html, seo, api, site }) {
  const { texts, heroes, code } = seo
  const languages = Object.keys(texts)
  const fixed = fixedPages({ ...seo, site })
  const missing = { status: 404, html: hidden(html) }
  const ask = (path) => fetch(`${api}${path}`, { signal: AbortSignal.timeout(WAIT_MS * 4) })

  const recordAt = remembering(async (pathname) => {
    const response = await ask(`/addresses/resolve?path=${encodeURIComponent(pathname)}`)
    if (response.ok) return response.json()
    // Missing and private look the same from outside. Any other 404 is an API
    // that does not know addresses yet, and says nothing about the record.
    if (response.status === 404 && (await response.json()).code === 'ADDRESS_NOT_FOUND') return null
    throw new Error(`Address answered ${response.status}`)
  }, { freshMs: ADDRESS_FRESH_MS, keep: 5000 })

  // Kept as the finished texts, not the API's answer: a team's holds every game.
  const aboutRecord = remembering(async (key) => {
    const [kind, id] = key.split(' ')
    const response = await ask(RECORDS[kind].source(id))
    if (response.status === 404 || response.status === 403) return null
    if (!response.ok) throw new Error(`Record answered ${response.status}`)
    const data = await response.json()
    return {
      first: RECORDS[kind].first?.(data),
      heads: Object.fromEntries(languages.map((language) => [language, RECORDS[kind].describe(data, texts[language], language)])),
    }
  }, { freshMs: RECORD_FRESH_MS, keep: 1000, stale: true })

  const visitor = (request, written) => {
    const language = written ?? languageFor(request, texts)
    return { language, text: texts[language], site, heroes, negotiated: !written && asksForLanguage(request) }
  }

  const recordPage = async (address, pathname, request) => {
    const record = await recordAt(pathname)
    if (!record) return missing
    if (record.path !== address) return { location: record.path + new URL(request.url, 'http://localhost').search }
    const page = withRecord(html, record)
    if (!RECORDS[record.kind]) return { status: 200, html: hidden(page) }
    const known = await aboutRecord(`${record.kind} ${record.id}`)
    if (!known) return missing
    const about = visitor(request)
    const head = known.heads[about.language]
    // An address with an id belongs to a record that is in no public list.
    return { status: 200, html: written(withFirstView(page, known.first), { ...head, indexed: head.indexed && !HAS_ID.test(record.path) }, { path: record.path, code: code[record.kind], ...about }) }
  }

  return async (address, request) => {
    const pathname = address.replace(/\/+$/, '') || '/'
    const lower = pathname.toLowerCase()
    const about = visitor(request, fixed.languageAt(lower))
    const page = fixed.at(lower, about.language)
    if (page) return { status: 200, html: written(html, page.head, { path: page.path, ...about }) }
    if (PRIVATE_PATH.test(pathname)) return { status: 200, html: hidden(html) }
    if (!RECORD_PATH.test(pathname)) return missing
    let timer
    try {
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The API took too long')), WAIT_MS) })
      return await Promise.race([recordPage(address, pathname, request), late])
    } catch (error) {
      // The app finds the record itself, so a visitor loses nothing.
      console.error('Record page error:', error.message)
      return { status: 200, html }
    } finally {
      clearTimeout(timer)
    }
  }
}
