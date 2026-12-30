import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import { gamePath, leaguePath, seasonPath, seriesPath, teamPath, tournamentGamePath, tournamentPath } from '../services/addresses/paths.js';
import {
  listedGameWhere,
  listedLeagueWhere,
  listedSeasonWhere,
  listedSeriesWhere,
  listedTeamWhere,
} from '../services/visibility.js';

/**
 * The data half of the site's sitemap: one URL per public page that shows a
 * record. The static pages and the help articles are known to the frontend,
 * which writes them into its own sitemap at build time and points its sitemap
 * index at this one.
 *
 * Only what a signed-out visitor finds in a list belongs here. An unlisted
 * league opens by link, but publishing that link to a search engine would
 * undo the point of unlisting it, so every query uses the listed* filters
 * with no viewer.
 *
 * Players are left out on purpose: their pages hold a private person's name and
 * little else, and frontend/seo.mjs asks search engines not to show them. In
 * tennis the "teams" are people too, so they and their games stay out as well.
 */

// The public site, not this API's host: the frontend proxies this document
// from its own domain, and every URL in it has to be on that domain.
const siteUrl = (): string => (process.env.SITE_URL || 'https://atm-online.cz').replace(/\/+$/, '');

const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

interface Entry {
  path: string;
  updatedAt: Date;
}

const urlEntry = (base: string, { path, updatedAt }: Entry): string =>
  `  <url><loc>${escapeXml(base + path)}</loc><lastmod>${updatedAt.toISOString()}</lastmod></url>`;

const select = { id: true, path: true, updatedAt: true } as const;
const latestGame = { select: { updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: 1 } as const;
const opponents = { homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } } as const;

/** A game has a page once it is being played (frontend utils/gameLink.ts). */
const HAS_PAGE = { status: { in: ['IN_PROGRESS', 'COMPLETED'] } } satisfies Prisma.GameWhereInput & Prisma.TournamentGameWhereInput;

const TEAM_SPORT = { sportType: { not: 'TENNIS' } } satisfies Prisma.LeagueWhereInput & Prisma.TournamentSeriesWhereInput;

/**
 * A team with neither a season nor a player has an empty page. The page itself
 * says the same to search engines (frontend/seoRecords.mjs).
 */
const HAS_CONTENT: Prisma.TeamWhereInput = {
  OR: [{ seasonTeams: { some: { season: listedSeasonWhere(undefined) } } }, { players: { some: {} } }],
  seasonTeams: { none: { season: { league: { sportType: 'TENNIS' } } } },
};

/** When the page last changed: a result changes it, not the record itself. */
const latest = (record: { updatedAt: Date }, ...games: { updatedAt: Date }[]): Date =>
  games.reduce((newest, game) => (game.updatedAt > newest ? game.updatedAt : newest), record.updatedAt);

export const getSitemap = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [leagues, seasons, teams, games, series, tournaments, tournamentGames] = await Promise.all([
      prisma.league.findMany({ where: listedLeagueWhere(undefined), select }),
      prisma.season.findMany({
        where: listedSeasonWhere(undefined),
        select: { ...select, games: latestGame },
      }),
      prisma.team.findMany({
        where: { AND: [listedTeamWhere(undefined), HAS_CONTENT] },
        // Only games anyone may see: the date of a hidden one says it exists.
        select: {
          ...select,
          homeGames: { ...latestGame, where: listedGameWhere(undefined) },
          awayGames: { ...latestGame, where: listedGameWhere(undefined) },
        },
      }),
      prisma.game.findMany({
        where: { AND: [HAS_PAGE, listedGameWhere(undefined), { season: { league: TEAM_SPORT } }] },
        select: { id: true, updatedAt: true, season: { select: { path: true } }, ...opponents },
      }),
      prisma.tournamentSeries.findMany({ where: listedSeriesWhere(undefined), select }),
      prisma.tournament.findMany({ where: { series: listedSeriesWhere(undefined) }, select: { ...select, games: latestGame } }),
      prisma.tournamentGame.findMany({
        where: { ...HAS_PAGE, tournament: { series: { AND: [listedSeriesWhere(undefined), TEAM_SPORT] } } },
        select: { id: true, updatedAt: true, tournament: { select: { path: true } }, ...opponents },
      }),
    ]);

    const entries: Entry[] = [
      ...leagues.map(r => ({ path: leaguePath(r), updatedAt: r.updatedAt })),
      ...seasons.map(r => ({ path: seasonPath(r), updatedAt: latest(r, ...r.games) })),
      ...teams.map(r => ({ path: teamPath(r), updatedAt: latest(r, ...r.homeGames, ...r.awayGames) })),
      ...games.map(r => ({ path: gamePath(r, r.season), updatedAt: r.updatedAt })),
      ...series.map(r => ({ path: seriesPath(r), updatedAt: r.updatedAt })),
      ...tournaments.map(r => ({ path: tournamentPath(r), updatedAt: latest(r, ...r.games) })),
      ...tournamentGames.map(r => ({ path: tournamentGamePath(r, r.tournament), updatedAt: r.updatedAt })),
    ];

    const base = siteUrl();
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...entries.map(entry => urlEntry(base, entry)),
      '</urlset>',
      '',
    ].join('\n');

    res.set('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(xml);
  } catch (error) {
    console.error('Sitemap error:', error);
    res.status(500).json({ error: 'Failed to build the sitemap' });
  }
};
