/**
 * The pages of leagues, seasons, teams, games, players and tournaments, before
 * the app takes over.
 *
 * Each has one public address (backend services/addresses). A request for any
 * other - an old link with an id, a name from before a rename - is sent there
 * for good, so links, printed codes and search results keep working.
 *
 * The app is drawn by JavaScript, which many search engines and link previews
 * do not run, so a season's title, description, picture and address are also
 * written into its page here. They come from people, so every value is escaped.
 */

const RECORD_PATH = /^\/(?:(?:leagues|season-detail|teams|players|games|tournaments|tournament)\/[^/]+|(?:leagues|tournaments)\/[^/]+\/[^/]+|tournament\/games\/[^/]+)\/?$/i
const SEASON_FRESH_MS = 5 * 60_000
// Short, and never stale: a record just hidden must soon be out of reach.
const ADDRESS_FRESH_MS = 60_000
const WAIT_MS = 1500
const DESCRIPTION_LENGTH = 220

const escapeHtml = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// Inside a <script>, only "<" could end it early.
const jsonForScript = (value) => JSON.stringify(value).replace(/</g, '\\u003c')

const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '')

const counted = (forms, count, language) =>
  fill(forms[new Intl.PluralRules(language).select(count)] ?? forms.other, { count })

/** "AHS 2026 - 2027"; a season that already carries the league's name says it once. */
export const seasonTitle = (season) => {
  const league = season.league?.name
  return !league || season.name.toLowerCase().includes(league.toLowerCase()) ? season.name : `${league} ${season.name}`
}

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

function describe(season, text, language) {
  const name = seasonTitle(season)
  const teams = (season.teams ?? []).map((team) => team.name)
  const facts = [
    season.league?.sportType && season.league.sportType !== 'OTHER' && text.sports[season.league.sportType],
    teams.length > 0 && counted(text.teams, teams.length, language),
    season._count?.games > 0 && counted(text.games, season._count.games, language),
  ].filter(Boolean).join(', ')
  const about = season.league?.description?.trim().replace(/\s+/g, ' ').replace(/\.$/, '')
  let description = [fill(text.description, { name }), about && `${about}.`, facts && `${facts}.`].filter(Boolean).join(' ')
  // As many teams as fit: a cut-off name helps no one.
  let listed = ''
  for (const team of teams) {
    const longer = listed ? `${listed}, ${team}` : team
    if (description.length + longer.length + text.playing.length > DESCRIPTION_LENGTH) break
    listed = longer
  }
  if (listed) description += ` ${fill(text.playing, { teams: listed })}`
  return description
}

/** The page's HTML with the season written into it. */
export function seasonPage(html, season, { path, language, texts, site, negotiated }) {
  const text = texts[language]
  const address = `${site}${path}`
  const title = `${fill(text.title, { name: seasonTitle(season) })} | ATM`
  const description = describe(season, text, language)
  const logo = season.league?.logo
  const image = logo && /^https:\/\//.test(logo) ? logo : `${site}/logo-full.png`
  const listed = (season.visibility ?? 'PUBLIC') === 'PUBLIC' && (season.league?.visibility ?? 'PUBLIC') === 'PUBLIC'
  const crumbs = [
    { name: text.home, item: `${site}/` },
    season.league
      ? { name: season.league.name, item: `${site}${season.league.path ?? `/leagues/${season.league.id}`}` }
      : { name: text.seasons, item: `${site}/seasons` },
    { name: season.name, item: address },
  ]
  const meta = (attribute, key, value) => `<meta ${attribute}="${key}" content="${escapeHtml(value)}" data-seo />`
  const head = [
    meta('name', 'description', description),
    ...(listed ? [] : [meta('name', 'robots', 'noindex')]),
    `<link rel="canonical" href="${escapeHtml(address)}" data-seo />`,
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'ATM'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', address),
    meta('property', 'og:image', image),
    meta('property', 'og:locale', text.locale.replace('-', '_')),
    meta('name', 'twitter:card', 'summary'),
    `<script type="application/ld+json" data-seo>${jsonForScript({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })),
    })}</script>`,
  ].join('\n    ')
  const teams = (season.teams ?? [])
    .map((team) => `<li><a href="${escapeHtml(team.path ?? `/teams/${team.id}`)}">${escapeHtml(team.name)}</a></li>`).join('')
  const plain = `<noscript><h1>${escapeHtml(seasonTitle(season))}</h1><p>${escapeHtml(description)}</p>${teams && `<ul>${teams}</ul>`}</noscript>`

  return withLanguage(html, language, negotiated)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', () => `  ${head}\n  </head>`)
    .replace('<div id="root"></div>', (root) => `${root}\n    ${plain}`)
}

// data-lang tells the app which language to open in when the visitor asked for none.
const withLanguage = (html, language, negotiated) =>
  html.replace(/(<html [^>]*?)lang="[^"]*"/, (_, before) => `${before}lang="${language}"${negotiated ? '' : ` data-lang="${language}"`}`)

// Tells the app which record its first address belongs to, so it need not ask.
const withRecord = (html, { id, path }) =>
  html.replace('<html ', () => `<html data-address="${escapeHtml(path)}" data-record="${escapeHtml(id)}" `)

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
 * Answers the pages above with `{ html }` or `{ location }`, the address to
 * redirect to. Null leaves the request to the caller.
 */
export function recordPages({ html, texts, api, site }) {
  const ask = (path) => fetch(`${api}${path}`, { signal: AbortSignal.timeout(WAIT_MS * 4) })

  const recordAt = remembering(async (pathname) => {
    const response = await ask(`/addresses/resolve?path=${encodeURIComponent(pathname)}`)
    if (response.ok) return response.json()
    // Missing and private look the same from outside. Any other 404 is an API
    // that does not know addresses yet, and says nothing about the record.
    if (response.status === 404 && (await response.json()).code === 'ADDRESS_NOT_FOUND') return null
    throw new Error(`Address answered ${response.status}`)
  }, { freshMs: ADDRESS_FRESH_MS, keep: 5000 })

  const seasonOf = remembering(async (id) => {
    const response = await ask(`/seasons/${id}`)
    if (response.status === 404 || response.status === 403) return null
    if (!response.ok) throw new Error(`Season answered ${response.status}`)
    return response.json()
  }, { freshMs: SEASON_FRESH_MS, keep: 500, stale: true })

  const hidden = { html: html.replace('</head>', '  <meta name="robots" content="noindex" data-seo />\n  </head>') }

  const answer = async (pathname, request) => {
    const record = await recordAt(pathname)
    if (!record) return hidden
    if (record.path !== pathname) return { location: record.path + new URL(request.url, 'http://localhost').search }
    const page = withRecord(html, record)
    if (record.kind !== 'season') return { html: page }
    const season = await seasonOf(record.id)
    if (!season) return hidden
    return {
      html: seasonPage(page, season, {
        path: record.path, language: languageFor(request, texts), texts, site, negotiated: asksForLanguage(request),
      }),
    }
  }

  return async (pathname, request) => {
    if (!RECORD_PATH.test(pathname) || (request.method !== 'GET' && request.method !== 'HEAD')) return null
    let timer
    try {
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The API took too long')), WAIT_MS) })
      return await Promise.race([answer(pathname, request), late])
    } catch (error) {
      // The app finds the record itself, so a visitor loses nothing.
      console.error('Record page error:', error.message)
      return null
    } finally {
      clearTimeout(timer)
    }
  }
}
