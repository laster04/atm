/**
 * What the pages of leagues, seasons, teams, games and tournaments tell search
 * engines and link previews, read from the public API. seo.mjs writes it into
 * the page. Names come from people; seo.mjs escapes everything.
 */

const DESCRIPTION_LENGTH = 220

export const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '')

const clean = (value) => (value ?? '').trim().replace(/\s+/g, ' ')
const isPublic = (...levels) => levels.every((level) => (level ?? 'PUBLIC') === 'PUBLIC')

/** "AHS 2026 - 2027"; a name that already carries its parent's says it once. */
const under = (parent, name) => {
  const [first, second] = [clean(parent), clean(name)]
  return !first || second.toLowerCase().includes(first.toLowerCase()) ? second : `${first} ${second}`
}

const counted = (forms, count, language) =>
  fill(forms[new Intl.PluralRules(language).select(count)] ?? forms.other, { count })

/** As many names as fit into what is left of the description: a cut-off name helps no one. */
const listed = (description, template, key, names) => {
  let list = ''
  for (const name of names.map(clean)) {
    const longer = list ? `${list}, ${name}` : name
    if (description.length + longer.length + template.length > DESCRIPTION_LENGTH) break
    list = longer
  }
  return list && fill(template, { [key]: list })
}

const sentences = (...parts) => parts.filter(Boolean).join(' ')
const sentence = (text) => clean(text) && `${clean(text).replace(/\.$/, '')}.`
const sportOf = (sportType, text) => sportType && sportType !== 'OTHER' ? text.sports[sportType] : ''
const facts = (...parts) => sentence(parts.filter(Boolean).join(', '))

/**
 * In tennis the "teams" are people. As with players, their names are not
 * offered to search engines. The sitemap does the same (backend
 * sitemapController.ts).
 */
const namesPeople = (sportType) => sportType === 'TENNIS'

const newestFirst = (rows) => [...rows].sort((a, b) => String(b.startDate ?? '').localeCompare(String(a.startDate ?? '')))

const addressOf = {
  league: (league) => league.path ?? `/leagues/${league.id}`,
  season: (season) => season.path ?? `/season-detail/${season.id}`,
  team: (team) => team.path ?? `/teams/${team.id}`,
  series: (series) => series.path ?? `/tournaments/${series.id}`,
  tournament: (tournament) => tournament.path ?? `/tournament/${tournament.id}`,
}

/** Only the named fields, and of those the ones that hold something. */
const only = (record, ...keys) =>
  record && Object.fromEntries(keys.filter((key) => record[key] != null).map((key) => [key, record[key]]))
const parent = (record) => only(record, 'id', 'name', 'path', 'sportType', 'logo', 'visibility')

const link = (kind, record, name = record.name) => ({ name: clean(name), path: addressOf[kind](record) })

/** "Raketáci – Vylítým 4:2 (20. 12. 2026)"; the score once it is settled. */
const matchName = (game, text) => {
  const settled = game.status === 'COMPLETED' && game.confirmed !== false && game.homeScore != null && game.awayScore != null
  // Dates are kept in UTC and played in Czechia, as the app shows them.
  const date = game.date && new Intl.DateTimeFormat(text.locale, { dateStyle: 'medium', timeZone: 'Europe/Prague' }).format(new Date(game.date))
  return [
    `${clean(game.homeTeam?.name) || '?'} – ${clean(game.awayTeam?.name) || '?'}`,
    settled && `${game.homeScore}:${game.awayScore}`,
    date && `(${date})`,
  ].filter(Boolean).join(' ')
}

const gameHead = (game, competition, text) => {
  const match = matchName(game, text)
  return {
    heading: match,
    title: fill(text.game.title, { match }),
    description: fill(text.game.description, { match, competition }),
  }
}

/**
 * By kind of record: where the API keeps it, and what its page says in one
 * language. `crumbs` lead to the page, the page itself left out; `links` are
 * for readers that do not run the app; `sport` picks the photograph behind the
 * heading (seo.mjs); `indexed: false` keeps it out of search
 * results. A player has none: a page with a private person's name is not
 * something to offer a search engine.
 *
 * `first` is the part of the record sent along with the page, so the app can
 * draw the heading and its photograph before the API answers
 * (src/utils/servedRecord.ts). It is readable in the page's source, so the
 * fields are named one by one and none of them holds a person's name.
 */
export const RECORDS = {
  league: {
    source: (id) => `/leagues/${id}`,
    first: (league) => ({
      ...parent(league),
      ...only(league, 'description'),
      seasons: (league.seasons ?? []).map((season) =>
        only(season, 'id', 'name', 'path', 'startDate', 'endDate', 'status', 'visibility', 'archivedAt', 'archivedGames', 'registrationOpen', '_count')),
    }),
    describe(league, text) {
      const name = clean(league.name)
      const seasons = newestFirst(league.seasons ?? [])
      const description = sentences(fill(text.league.description, { name }), sentence(league.description), facts(sportOf(league.sportType, text)))
      return {
        heading: name,
        title: fill(text.league.title, { name }),
        description: sentences(description, listed(description, text.league.seasons, 'seasons', seasons.map((season) => season.name))),
        image: league.logo,
        sport: league.sportType ?? null,
        crumbs: [{ name: text.nav.leagues, path: '/leagues' }],
        links: seasons.map((season) => link('season', season, under(name, season.name))),
        indexed: isPublic(league.visibility),
      }
    },
  },

  season: {
    source: (id) => `/seasons/${id}`,
    first: (season) => ({
      ...only(season, 'id', 'name', 'path', 'startDate', 'endDate', 'status', 'visibility', 'archivedAt', 'archivedGames'),
      league: parent(season.league),
      _count: { games: 0, ...season._count, teams: season.teams?.length ?? 0 },
    }),
    describe(season, text, language) {
      const { league } = season
      const name = under(league?.name, season.name)
      const teams = season.teams ?? []
      const named = namesPeople(league?.sportType) ? [] : teams
      const description = sentences(
        fill(text.season.description, { name }),
        sentence(league?.description),
        facts(
          sportOf(league?.sportType, text),
          teams.length > 0 && counted(text.teams, teams.length, language),
          season._count?.games > 0 && counted(text.games, season._count.games, language),
        ),
      )
      return {
        heading: name,
        title: fill(text.season.title, { name }),
        description: sentences(description, listed(description, text.season.playing, 'teams', named.map((team) => team.name))),
        image: league?.logo,
        sport: league?.sportType ?? null,
        crumbs: [league ? link('league', league) : { name: text.nav.seasons, path: '/seasons' }],
        name: season.name,
        links: named.map((team) => link('team', team)),
        indexed: isPublic(season.visibility, league?.visibility),
      }
    },
  },

  team: {
    source: (id) => `/teams/${id}`,
    describe(team, text) {
      const name = clean(team.name)
      const { season } = team
      const competition = season && under(season.league?.name, season.name)
      return {
        heading: name,
        // Many teams share a name; the league says which one this is.
        title: fill(text.team.title, { name: season?.league ? `${name} (${clean(season.league.name)})` : name }),
        description: sentences(
          fill(text.team.description, { name }),
          competition && fill(text.team.plays, { competition }),
          facts(sportOf(season?.league?.sportType, text)),
        ),
        image: team.logo,
        crumbs: [{ name: text.nav.teams, path: '/teams' }],
        links: season ? [link('season', season, competition)] : [],
        // The sitemap leaves the same teams out (backend sitemapController.ts).
        indexed: (!!season || (team.players ?? []).length > 0) && !namesPeople(season?.league?.sportType),
      }
    },
  },

  game: {
    source: (id) => `/games/${id}/detail`,
    describe({ game, season, league }, text) {
      const competition = under(league?.name, season.name)
      return {
        ...gameHead(game, competition, text),
        image: league?.logo,
        crumbs: [link('season', season, competition)],
        links: [game.homeTeam, game.awayTeam].filter(Boolean).map((team) => link('team', team)),
        indexed: !namesPeople(league?.sportType),
      }
    },
  },

  series: {
    source: (id) => `/tournaments/series/${id}`,
    first: (series) => ({
      ...parent(series),
      ...only(series, 'description'),
      tournaments: (series.tournaments ?? []).map((tournament) =>
        only(tournament, 'id', 'name', 'path', 'year', 'status', 'location', 'registrationOpen', '_count')),
    }),
    describe(series, text) {
      const name = clean(series.name)
      const tournaments = newestFirst(series.tournaments ?? [])
      const description = sentences(fill(text.series.description, { name }), sentence(series.description), facts(sportOf(series.sportType, text)))
      return {
        heading: name,
        title: fill(text.series.title, { name }),
        description: sentences(description, listed(description, text.series.editions, 'tournaments', tournaments.map((tournament) => tournament.name))),
        image: series.logo,
        sport: series.sportType ?? null,
        crumbs: [{ name: text.nav.tournaments, path: '/tournaments' }],
        links: tournaments.map((tournament) => link('tournament', tournament, under(name, tournament.name))),
        indexed: isPublic(series.visibility),
      }
    },
  },

  tournament: {
    source: (id) => `/tournaments/${id}`,
    first: (tournament) => ({
      ...only(tournament, 'id', 'name', 'path', 'status', 'startDate', 'endDate', 'location', 'branding'),
      series: parent(tournament.series),
      _count: { teams: tournament.teams?.length ?? 0, games: tournament.games?.length ?? 0 },
    }),
    describe(tournament, text, language) {
      const { series } = tournament
      const name = under(series?.name, tournament.name)
      const teams = tournament.teams ?? []
      const named = namesPeople(series?.sportType) ? [] : teams
      const description = sentences(
        fill(text.tournament.description, { name }),
        facts(
          sportOf(series?.sportType, text),
          clean(tournament.location),
          teams.length > 0 && counted(text.teams, teams.length, language),
        ),
      )
      return {
        heading: name,
        title: fill(text.tournament.title, { name }),
        description: sentences(description, listed(description, text.tournament.playing, 'teams', named.map((team) => team.name))),
        image: series?.logo,
        sport: series?.sportType ?? null,
        crumbs: [series ? link('series', series) : { name: text.nav.tournaments, path: '/tournaments' }],
        name: tournament.name,
        links: [],
        indexed: isPublic(series?.visibility),
      }
    },
  },

  tournamentGame: {
    source: (id) => `/tournaments/games/${id}/detail`,
    describe({ game, tournament, series }, text) {
      const competition = under(series?.name, tournament.name)
      return {
        ...gameHead(game, competition, text),
        image: series?.logo,
        crumbs: [link('tournament', tournament, competition)],
        links: [],
        indexed: !namesPeople(series?.sportType),
      }
    },
  },
}
