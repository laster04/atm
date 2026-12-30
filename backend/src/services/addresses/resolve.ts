import { AddressKind, Prisma } from '@prisma/client';
import prisma from '../../config/database.js';
import { AuthUser } from '../../types/index.js';
import {
  listedGameWhere, listedLeagueWhere, listedPlayerWhere, listedSeasonWhere, listedSeriesWhere, listedTeamWhere,
  viewableGameWhere, viewableLeagueWhere, viewableSeasonWhere, viewableSeriesWhere, viewableTournamentWhere,
} from '../visibility.js';
import * as paths from './paths.js';

type Viewer = AuthUser | undefined;

export type RecordKind = 'league' | 'season' | 'team' | 'player' | 'game' | 'series' | 'tournament' | 'tournamentGame';

export interface Resolved {
  kind: RecordKind;
  id: string;
  /** Where the record lives now; anything else leading to it should redirect here. */
  path: string;
}

/**
 * Finds the record behind a public address: a readable one, one from before a
 * rename, or the old kind with an id.
 *
 * An id cannot be guessed, so it opens whatever its holder may view. A readable
 * address can, so it opens only what the viewer also finds in a list. Null for
 * the rest, so a hidden record looks like a missing one.
 */
export async function resolveAddress(pathname: string, viewer: Viewer): Promise<Resolved | null> {
  const parts = partsOf(pathname);
  if (!parts) return null;
  const [place, first, second, ...rest] = parts;
  if (!first || rest.length > 0) return null;

  if (place === 'tournament' && first === 'games') return second ? tournamentGame(second, viewer) : null;
  if (place === 'leagues') return second ? season(first, second, viewer) : league(first, viewer);
  if (place === 'tournaments') return second ? tournament(first, second, viewer) : series(first, viewer);
  if (second) return null;
  switch (place) {
    case 'season-detail': return paths.isId(first) ? seasonWhere({ id: first }, viewableSeasonWhere(viewer)) : null;
    case 'tournament': return paths.isId(first) ? tournamentWhere({ id: first }, viewableTournamentWhere(viewer)) : null;
    case 'teams': return team(first, viewer);
    case 'players': return player(first, viewer);
    case 'games': return game(first, viewer);
    default: return null;
  }
}

/** The address in pieces, each an id or a slug however it was typed. */
const partsOf = (pathname: string): string[] | null => {
  try {
    return pathname.split('/').filter(Boolean).map((part) => {
      const text = decodeURIComponent(part).toLowerCase();
      // Not shortened: a game's code is at the very end.
      return paths.isId(text) ? text : paths.slugify(text, Infinity);
    });
  } catch {
    return null;
  }
};

const ownerOf = async (kind: AddressKind, slug: string, parentId = ''): Promise<string | null> =>
  (await prisma.address.findUnique({
    where: { kind_parentId_slug: { kind, parentId, slug } }, select: { targetId: true },
  }))?.targetId ?? null;

const select = { id: true, path: true } as const;

async function findLeague(part: string, viewer: Viewer) {
  const byId = paths.isId(part);
  const id = byId ? part : await ownerOf('LEAGUE', part);
  return id && prisma.league.findFirst({ where: { AND: [{ id }, byId ? viewableLeagueWhere(viewer) : listedLeagueWhere(viewer)] }, select });
}

async function league(part: string, viewer: Viewer): Promise<Resolved | null> {
  const found = await findLeague(part, viewer);
  return found ? { kind: 'league', id: found.id, path: paths.leaguePath(found) } : null;
}

async function seasonWhere(own: Prisma.SeasonWhereInput, visible: Prisma.SeasonWhereInput): Promise<Resolved | null> {
  const found = await prisma.season.findFirst({ where: { AND: [own, visible] }, select });
  return found && { kind: 'season', id: found.id, path: paths.seasonPath(found) };
}

async function season(leaguePart: string, part: string, viewer: Viewer): Promise<Resolved | null> {
  const parent = await findLeague(leaguePart, viewer);
  const id = parent && await ownerOf('SEASON', part, parent.id);
  return id ? seasonWhere({ id }, listedSeasonWhere(viewer)) : null;
}

async function findSeries(part: string, viewer: Viewer) {
  const byId = paths.isId(part);
  const id = byId ? part : await ownerOf('SERIES', part);
  return id && prisma.tournamentSeries.findFirst({ where: { AND: [{ id }, byId ? viewableSeriesWhere(viewer) : listedSeriesWhere(viewer)] }, select });
}

async function series(part: string, viewer: Viewer): Promise<Resolved | null> {
  const found = await findSeries(part, viewer);
  return found ? { kind: 'series', id: found.id, path: paths.seriesPath(found) } : null;
}

async function tournamentWhere(own: Prisma.TournamentWhereInput, visible: Prisma.TournamentWhereInput): Promise<Resolved | null> {
  const found = await prisma.tournament.findFirst({ where: { AND: [own, visible] }, select });
  return found && { kind: 'tournament', id: found.id, path: paths.tournamentPath(found) };
}

async function tournament(seriesPart: string, part: string, viewer: Viewer): Promise<Resolved | null> {
  const parent = await findSeries(seriesPart, viewer);
  const id = parent && await ownerOf('TOURNAMENT', part, parent.id);
  return id ? tournamentWhere({ id }, { series: listedSeriesWhere(viewer) }) : null;
}

async function team(part: string, viewer: Viewer): Promise<Resolved | null> {
  const byId = paths.isId(part);
  const id = byId ? part : await ownerOf('TEAM', part);
  // A team's page opens for anyone with its id; what it hides is inside.
  const found = id && await prisma.team.findFirst({ where: { AND: [{ id }, byId ? {} : listedTeamWhere(viewer)] }, select });
  return found ? { kind: 'team', id: found.id, path: paths.teamPath(found) } : null;
}

/** The id that starts with the eight characters at the end of an address. */
async function idByCode(table: 'players' | 'games' | 'tournament_games', part: string): Promise<string | null> {
  const code = /^(?:.*-)?([0-9a-f]{8})$/.exec(part)?.[1];
  if (!code) return null;
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM ${Prisma.raw(`"${table}"`)} WHERE left("id", 8) = ${code}`;
  return rows[0]?.id ?? null;
}

async function player(part: string, viewer: Viewer): Promise<Resolved | null> {
  const byId = paths.isId(part);
  const id = byId ? part : await idByCode('players', part);
  const found = id && await prisma.player.findFirst({
    where: { AND: [{ id }, byId ? {} : listedPlayerWhere(viewer)] },
    select: { id: true, team: { select: { path: true } } },
  });
  return found ? { kind: 'player', id: found.id, path: paths.playerPath(found, found.team) } : null;
}

const teams = { homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } } as const;

async function game(part: string, viewer: Viewer): Promise<Resolved | null> {
  const byId = paths.isId(part);
  const id = byId ? part : await idByCode('games', part);
  const found = id && await prisma.game.findFirst({
    where: { AND: [{ id }, byId ? viewableGameWhere(viewer) : listedGameWhere(viewer)] },
    select: { id: true, season: { select: { path: true } }, ...teams },
  });
  return found ? { kind: 'game', id: found.id, path: paths.gamePath(found, found.season) } : null;
}

async function tournamentGame(part: string, viewer: Viewer): Promise<Resolved | null> {
  const byId = paths.isId(part);
  const id = byId ? part : await idByCode('tournament_games', part);
  const found = id && await prisma.tournamentGame.findFirst({
    where: { AND: [{ id }, { tournament: byId ? viewableTournamentWhere(viewer) : { series: listedSeriesWhere(viewer) } }] },
    select: { id: true, tournament: { select: { path: true } }, ...teams },
  });
  return found ? { kind: 'tournamentGame', id: found.id, path: paths.tournamentGamePath(found, found.tournament) } : null;
}
