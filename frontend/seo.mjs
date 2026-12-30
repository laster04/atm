/**
 * The season pages as a search engine or a link preview needs them. The app
 * is drawn by JavaScript, which many of them do not run, so the server writes
 * the season's title, description, picture and address into the page itself.
 *
 * Everything here comes from people (names, descriptions), so every value is
 * escaped before it goes into the page.
 */

const SEASON_PATH = /^\/season-detail\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/i
const FRESH_MS = 5 * 60_000
const WAIT_MS = 1500
const KEEP = 500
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
export function seasonPage(html, season, { id, language, texts, site, negotiated }) {
  const text = texts[language]
  const address = `${site}/season-detail/${id.toLowerCase()}`
  const title = `${fill(text.title, { name: seasonTitle(season) })} | ATM`
  const description = describe(season, text, language)
  const logo = season.league?.logo
  const image = logo && /^https:\/\//.test(logo) ? logo : `${site}/logo-full.png`
  const listed = (season.visibility ?? 'PUBLIC') === 'PUBLIC' && (season.league?.visibility ?? 'PUBLIC') === 'PUBLIC'
  const crumbs = [
    { name: text.home, item: `${site}/` },
    season.league
      ? { name: season.league.name, item: `${site}/leagues/${season.league.id}` }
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
    .map((team) => `<li><a href="/teams/${escapeHtml(team.id)}">${escapeHtml(team.name)}</a></li>`).join('')
  const plain = `<noscript><h1>${escapeHtml(seasonTitle(season))}</h1><p>${escapeHtml(description)}</p>${teams && `<ul>${teams}</ul>`}</noscript>`

  return withLanguage(html, language, negotiated)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace('</head>', () => `  ${head}\n  </head>`)
    .replace('<div id="root"></div>', (root) => `${root}\n    ${plain}`)
}

// data-lang tells the app which language to open in when the visitor asked for none.
const withLanguage = (html, language, negotiated) =>
  html.replace(/<html lang="[^"]*"/, () => `<html lang="${language}"${negotiated ? '' : ` data-lang="${language}"`}`)

/** Answers season pages; anything it cannot improve is left to the caller. */
export function seasonPages({ html, texts, api, site }) {
  const known = new Map()

  const load = async (id) => {
    const response = await fetch(`${api}/seasons/${id}`, { signal: AbortSignal.timeout(WAIT_MS * 4) })
    // Missing and private look the same from outside, and stay out of search.
    if (response.status === 404 || response.status === 403) return null
    if (!response.ok) throw new Error(`Season answered ${response.status}`)
    return response.json()
  }

  // A known season is shown at once and refreshed behind the visitor's back.
  const seasonOf = (id) => {
    const entry = known.get(id)
    if (entry && Date.now() - entry.at < FRESH_MS) return entry.season
    if (!entry?.loading) {
      const loading = load(id)
      known.delete(id)
      known.set(id, { ...entry, at: entry?.at ?? 0, loading })
      if (known.size > KEEP) known.delete(known.keys().next().value)
      loading.then(
        (season) => known.set(id, { season: Promise.resolve(season), at: Date.now() }),
        () => { if (entry) known.set(id, { ...entry, loading: undefined }); else known.delete(id) },
      )
      return entry?.season ?? loading
    }
    return entry.season ?? entry.loading
  }

  return async (pathname, request) => {
    const id = SEASON_PATH.exec(pathname)?.[1]?.toLowerCase()
    if (!id || (request.method !== 'GET' && request.method !== 'HEAD')) return null
    let timer
    try {
      const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Season took too long')), WAIT_MS) })
      const season = await Promise.race([seasonOf(id), late])
      if (!season) return html.replace('</head>', '  <meta name="robots" content="noindex" data-seo />\n  </head>')
      const language = languageFor(request, texts)
      return seasonPage(html, season, { id, language, texts, site, negotiated: asksForLanguage(request) })
    } catch (error) {
      // The app loads the season itself, so a visitor loses nothing.
      console.error('Season page error:', error.message)
      return null
    } finally {
      clearTimeout(timer)
    }
  }
}
