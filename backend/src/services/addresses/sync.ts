import { AddressKind, Prisma } from '@prisma/client';
import prisma from '../../config/database.js';
import { listedLeagueWhere, listedSeasonWhere, listedSeriesWhere, listedTeamWhere } from '../visibility.js';
import { isId, slugify } from './paths.js';

/**
 * Gives every record the public can find in a list its readable address, and
 * takes it back from one that is no longer listed.
 *
 * What is listed depends on much more than the record itself: a season on its
 * league and plan, a team on every season it plays in. So nothing here follows
 * single changes; each pass compares all records with what they should have and
 * writes only the difference. It runs when the app starts, after changes and
 * every few minutes (jobs/addressSync.ts).
 *
 * A stale `path` never opens anything: resolve.ts asks who may see the record
 * each time.
 */

// Any constant; it only has to be the same in every instance of the app.
const LOCK_ID = 7_310_023;

const TABLES: Record<AddressKind, string> = {
  LEAGUE: 'leagues',
  SEASON: 'seasons',
  TEAM: 'teams',
  SERIES: 'tournament_series',
  TOURNAMENT: 'tournaments',
};

interface Listed {
  id: string;
  name: string;
  path: string | null;
  /** The league of a season, the series of a tournament; empty for the rest. */
  parentId: string;
  /** What the address starts with: "/teams", or the parent's own address. */
  under: string;
}

const key = (parentId: string, slug: string): string => `${parentId}/${slug}`;

/** A name's slug, or the plain word for a name with nothing to write in Latin letters. */
const baseSlug = (name: string, kind: AddressKind): string => {
  const slug = slugify(name);
  return slug && !isId(slug) ? slug : kind.toLowerCase();
};

const fits = (slug: string, base: string): boolean =>
  slug === base || (slug.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1)));

/** Settles the addresses of one kind and returns them by record id. */
async function settle(tx: Prisma.TransactionClient, kind: AddressKind, listed: Listed[]): Promise<Map<string, string>> {
  const table = Prisma.raw(`"${TABLES[kind]}"`);

  // The address of a deleted record is free again.
  await tx.$executeRaw`DELETE FROM "addresses" a WHERE a."kind" = ${kind}::"AddressKind"
    AND NOT EXISTS (SELECT 1 FROM ${table} r WHERE r."id" = a."target_id")`;
  // Raw, here and below: the record did not change, so neither may its updatedAt.
  await tx.$executeRaw`UPDATE ${table} SET "path" = NULL WHERE "path" IS NOT NULL AND NOT ("id" = ANY(${listed.map((row) => row.id)}))`;

  const given = await tx.address.findMany({
    where: { kind },
    select: { parentId: true, slug: true, targetId: true },
    orderBy: { createdAt: 'asc' },
  });
  const ownerOf = new Map(given.map((address) => [key(address.parentId, address.slug), address.targetId]));
  const ownSlugs = new Map<string, string[]>();
  for (const { parentId, slug, targetId } of given) {
    const own = key(parentId, targetId);
    ownSlugs.set(own, [...(ownSlugs.get(own) ?? []), slug]);
  }

  const paths = new Map<string, string>();
  for (const row of listed) {
    const base = baseSlug(row.name, kind);
    const current = row.path?.split('/').pop();
    const own = (ownSlugs.get(key(row.parentId, row.id)) ?? []).filter((slug) => fits(slug, base));
    // The address it has, else one it had under this name, else a new one.
    let slug = current && own.includes(current) ? current : own[0];
    if (!slug) {
      slug = base;
      for (let n = 2; ownerOf.has(key(row.parentId, slug)); n++) slug = `${base}-${n}`;
      await tx.address.create({ data: { kind, parentId: row.parentId, slug, targetId: row.id } });
      ownerOf.set(key(row.parentId, slug), row.id);
    }
    const path = `${row.under}/${slug}`;
    if (path !== row.path) await tx.$executeRaw`UPDATE ${table} SET "path" = ${path} WHERE "id" = ${row.id}`;
    paths.set(row.id, path);
  }
  return paths;
}

export async function syncAddresses(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_ID})`;
    const select = { id: true, name: true, path: true } as const;
    // Whoever was here first gets the plain name.
    const orderBy = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

    const leagues = await tx.league.findMany({ where: listedLeagueWhere(undefined), select, orderBy });
    const leaguePaths = await settle(tx, 'LEAGUE', leagues.map((row) => ({ ...row, parentId: '', under: '/leagues' })));

    const seasons = await tx.season.findMany({ where: listedSeasonWhere(undefined), select: { ...select, leagueId: true }, orderBy });
    await settle(tx, 'SEASON', seasons.map(({ leagueId, ...row }) => ({ ...row, parentId: leagueId, under: leaguePaths.get(leagueId)! })));

    const series = await tx.tournamentSeries.findMany({ where: listedSeriesWhere(undefined), select, orderBy });
    const seriesPaths = await settle(tx, 'SERIES', series.map((row) => ({ ...row, parentId: '', under: '/tournaments' })));

    const tournaments = await tx.tournament.findMany({
      where: { series: listedSeriesWhere(undefined) }, select: { ...select, seriesId: true }, orderBy,
    });
    await settle(tx, 'TOURNAMENT', tournaments.map(({ seriesId, ...row }) => ({ ...row, parentId: seriesId, under: seriesPaths.get(seriesId)! })));

    const teams = await tx.team.findMany({
      where: listedTeamWhere(undefined), select: { ...select, _count: { select: { seasonTeams: true } } }, orderBy,
    });
    // A team that plays comes before an empty namesake.
    const playing = [...teams].sort((a, b) => Number(b._count.seasonTeams > 0) - Number(a._count.seasonTeams > 0));
    await settle(tx, 'TEAM', playing.map(({ _count, ...row }) => ({ ...row, parentId: '', under: '/teams' })));
  }, { timeout: 2 * 60_000, maxWait: 10_000 });
}
