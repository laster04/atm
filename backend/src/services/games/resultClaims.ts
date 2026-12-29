import type { Game, GameStatus, Prisma, SportType } from '@prisma/client';
import prisma, { type DbClient } from '../../config/database.js';
import { auditSnapshot, recordAudit } from '../audit/record.js';
import { syncPlayoff } from '../playoff/sync.js';
import { syncFixtureEvents } from '../teamEvents/mirror.js';

/**
 * Both teams say how a league game ended; when they say the same thing, the
 * season manager has nothing left to check.
 *
 * Each team's manager sends one claim per game, which a second send replaces.
 * Two claims with the same score complete and confirm the game at once, if the
 * season allows it. Two that differ, or a claim that contradicts a score
 * already on the game, leave the game alone: the season manager sees both and
 * decides, as before.
 *
 * When only one team sends a score, the other has a day to send its own. After
 * that the one score counts, so a result is not lost because one side stayed
 * silent. `jobs/claimDeadline.ts` settles those games.
 */

/** How long the other team has to answer the first score. */
export const CLAIM_DEADLINE_MS = 24 * 60 * 60 * 1000;

/** Sports whose result is more than a score. Their tables need sets and balls. */
const NOT_CLAIMABLE_SPORTS: SportType[] = ['VOLLEYBALL', 'TENNIS'];

export type ClaimBlock = 'SPORT' | 'CONFIRMED' | 'ARCHIVED' | 'NOT_PLAYED_YET' | 'NOT_PLAYED';

export type ClaimOutcome =
  /** Only one team has sent its score. */
  | 'WAITING'
  /** Both agree and the game is now confirmed. */
  | 'CONFIRMED'
  /** Only one team sent its score, the other let its day pass, and the game is confirmed. */
  | 'CONFIRMED_BY_ONE'
  /** Both agree, but the season leaves confirmation to its manager. */
  | 'AGREED'
  /** The two teams report different scores. */
  | 'DISAGREE'
  /** Both agree, but the game already holds another score: its event log, or one entered by hand. */
  | 'CONFLICTS_WITH_GAME'
  /** Both agree on a draw, which a play-off game cannot end in. */
  | 'NEEDS_WINNER';

interface ClaimableGame {
  date: Date | null;
  status: GameStatus;
  confirmedAt: Date | null;
  season: { archivedAt: Date | null; league: { sportType: SportType } };
}

/** Why a team cannot send a score for this game now, or null when it can. */
export const claimBlock = (game: ClaimableGame, now = new Date()): ClaimBlock | null => {
  if (NOT_CLAIMABLE_SPORTS.includes(game.season.league.sportType)) return 'SPORT';
  if (game.season.archivedAt) return 'ARCHIVED';
  if (game.confirmedAt) return 'CONFIRMED';
  if (game.status === 'POSTPONED' || game.status === 'CANCELLED') return 'NOT_PLAYED';
  // A result can only be reported for a game that has started.
  if (!game.date || game.date > now) return 'NOT_PLAYED_YET';
  return null;
};

const GAME_AUDIT_FIELDS = ['homeScore', 'awayScore', 'status', 'confirmedAt'] as const;

/**
 * Compares the two claims on a game and, when they agree, settles it. Runs in
 * the transaction that wrote the claim, so the game and the claim that settled
 * it commit together. The caller syncs the play-off and calendar afterwards.
 */
export const settleClaims = async (
  tx: DbClient,
  gameId: string,
  actorId: string | null
): Promise<ClaimOutcome> => {
  const game = await tx.game.findUniqueOrThrow({
    where: { id: gameId },
    include: {
      season: { select: { autoConfirmAgreed: true, plan: true } },
      resultClaims: true,
    },
  });
  if (game.confirmedAt) return claimState(game, true) ?? 'WAITING';

  // A season waiting for its League plan confirms nothing: agreeing teams stay AGREED.
  const state = claimState(game, game.season.autoConfirmAgreed && game.season.plan !== 'UNPAID');
  if (state !== 'CONFIRMED') return state ?? 'WAITING';

  await confirmWith(tx, game, game.resultClaims[0], 'AUTO_CONFIRM', actorId);
  return 'CONFIRMED';
};

type Score = { homeScore: number; awayScore: number };

/** Closes the game with a score the teams sent. */
const confirmWith = async (
  tx: DbClient,
  game: Game,
  { homeScore, awayScore }: Score,
  action: 'AUTO_CONFIRM' | 'DEADLINE_CONFIRM',
  actorId: string | null
): Promise<void> => {
  const updated = await tx.game.update({
    where: { id: game.id },
    data: {
      ...(!game.eventsAuthoritative && { homeScore, awayScore }),
      status: 'COMPLETED',
      confirmedAt: new Date(),
      // Nobody confirmed it by hand; the trail names who sent the deciding claim.
      confirmedById: null,
    },
  });
  await recordAudit(
    {
      entityType: 'Game',
      entityId: game.id,
      action,
      before: auditSnapshot(game, [...GAME_AUDIT_FIELDS]),
      after: auditSnapshot(updated, [...GAME_AUDIT_FIELDS]),
      actorId,
    },
    tx
  );
};

/**
 * Holds the game until the transaction ends, so a claim being sent and the
 * deadline passing cannot both settle it.
 */
export const lockGame = async (tx: DbClient, gameId: string): Promise<void> => {
  await tx.$queryRaw`SELECT 1 FROM games WHERE id = ${gameId} FOR UPDATE`;
};

/** What keeps a score the teams sent from closing the game. */
const scoreProblem = (
  game: Pick<Game, 'eventsAuthoritative' | 'status' | 'homeScore' | 'awayScore' | 'playoffSeriesId'>,
  sent: Score
): 'CONFLICTS_WITH_GAME' | 'NEEDS_WINNER' | null => {
  // A score the game already carries - derived from its event log, or entered
  // by the season manager - is not overwritten by the teams' word.
  const hasScore = game.eventsAuthoritative || (game.status === 'COMPLETED' && game.homeScore !== null);
  if (hasScore && (game.homeScore !== sent.homeScore || game.awayScore !== sent.awayScore)) return 'CONFLICTS_WITH_GAME';
  if (game.playoffSeriesId && sent.homeScore === sent.awayScore) return 'NEEDS_WINNER';
  return null;
};

/** How the claims on a game stand, worked out without changing anything. */
export const claimState = (game: {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  status: GameStatus;
  eventsAuthoritative: boolean;
  playoffSeriesId: string | null;
  confirmedAt: Date | null;
  resultClaims: { teamId: string; homeScore: number; awayScore: number }[];
}, autoConfirmAgreed: boolean): ClaimOutcome | null => {
  const home = game.resultClaims.find(c => c.teamId === game.homeTeamId);
  const away = game.resultClaims.find(c => c.teamId === game.awayTeamId);
  if (!home && !away) return null;
  if (game.confirmedAt) return home && away ? 'CONFIRMED' : null;
  if (!home || !away) return 'WAITING';
  if (home.homeScore !== away.homeScore || home.awayScore !== away.awayScore) return 'DISAGREE';
  return scoreProblem(game, home) ?? (autoConfirmAgreed ? 'CONFIRMED' : 'AGREED');
};

/** What `loneClaimDeadline` reads of a game. */
export const DEADLINE_FIELDS = {
  id: true, date: true, homeTeamId: true, awayTeamId: true, homeScore: true, awayScore: true,
  status: true, eventsAuthoritative: true, playoffSeriesId: true, confirmedAt: true,
  season: { select: { archivedAt: true, autoConfirmAgreed: true, plan: true, league: { select: { sportType: true } } } },
  resultClaims: { select: { teamId: true, homeScore: true, awayScore: true, updatedAt: true } },
} satisfies Prisma.GameSelect;

type DeadlineGame = Prisma.GameGetPayload<{ select: typeof DEADLINE_FIELDS }>;

interface LastConfirm {
  action: string;
  createdAt: Date;
}

/** The last time each game was confirmed, also when it has been reopened since. */
export const lastConfirms = async (gameIds: string[], tx: DbClient = prisma): Promise<Map<string, LastConfirm>> => {
  if (gameIds.length === 0) return new Map();
  const entries = await tx.auditLog.findMany({
    where: {
      entityType: 'Game',
      entityId: { in: gameIds },
      action: { in: ['CONFIRM', 'AUTO_CONFIRM', 'DEADLINE_CONFIRM'] },
    },
    select: { entityId: true, action: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  return new Map(entries.map(entry => [entry.entityId, entry]));
};

const loneClaim = (game: Pick<DeadlineGame, 'homeTeamId' | 'awayTeamId' | 'resultClaims'>) => {
  const sent = game.resultClaims.filter(c => c.teamId === game.homeTeamId || c.teamId === game.awayTeamId);
  return sent.length === 1 ? sent[0] : null;
};

/**
 * When the only score sent starts to count, or null when it never will by
 * itself: the season's manager confirms every game, or this one needs a person.
 */
export const loneClaimDeadline = (game: DeadlineGame, lastConfirm?: LastConfirm, now = new Date()): Date | null => {
  const claim = loneClaim(game);
  if (!claim || !game.season.autoConfirmAgreed || game.season.plan === 'UNPAID') return null;
  if (claimBlock(game, now) || scoreProblem(game, claim)) return null;
  // Sent before the game's present date, so it is about a day that was moved.
  if (game.date! > claim.updatedAt) return null;
  // Confirmed since and reopened: the season manager has taken the game over.
  if (lastConfirm && lastConfirm.createdAt >= claim.updatedAt) return null;
  return new Date(claim.updatedAt.getTime() + CLAIM_DEADLINE_MS);
};

/** `claimState`, telling apart a game confirmed because only one team answered. */
export const claimStanding = (game: DeadlineGame, lastConfirm?: LastConfirm) => ({
  state: game.confirmedAt && lastConfirm?.action === 'DEADLINE_CONFIRM' && loneClaim(game)
    ? 'CONFIRMED_BY_ONE' as const
    : claimState(game, game.season.autoConfirmAgreed),
  deadline: loneClaimDeadline(game, lastConfirm),
});

/** Confirms one game whose second team let its day pass. False when there is nothing to confirm any more. */
const settleLoneClaim = (gameId: string, now: Date): Promise<boolean> =>
  prisma.$transaction(async tx => {
    await lockGame(tx, gameId);
    const game = await tx.game.findUnique({
      where: { id: gameId },
      include: { season: DEADLINE_FIELDS.season, resultClaims: DEADLINE_FIELDS.resultClaims },
    });
    if (!game) return false;
    const deadline = loneClaimDeadline(game, (await lastConfirms([gameId], tx)).get(gameId), now);
    if (!deadline || deadline > now) return false;
    await confirmWith(tx, game, loneClaim(game)!, 'DEADLINE_CONFIRM', null);
    return true;
  });

/** Confirms every game where one team sent a score and the other let its day pass. Returns how many. */
export const settleOverdueClaims = async (now = new Date()): Promise<number> => {
  const candidates = await prisma.game.findMany({
    where: {
      confirmedAt: null,
      status: { notIn: ['POSTPONED', 'CANCELLED'] },
      date: { lte: now },
      season: { archivedAt: null, autoConfirmAgreed: true, league: { sportType: { notIn: NOT_CLAIMABLE_SPORTS } } },
      resultClaims: { some: { updatedAt: { lte: new Date(now.getTime() - CLAIM_DEADLINE_MS) } } },
    },
    select: { ...DEADLINE_FIELDS, seasonId: true },
    orderBy: { date: 'asc' },
  });
  const confirms = await lastConfirms(candidates.map(game => game.id));

  let settled = 0;
  const seasons = new Set<string>();
  for (const game of candidates) {
    const deadline = loneClaimDeadline(game, confirms.get(game.id), now);
    if (!deadline || deadline > now) continue;
    try {
      if (!(await settleLoneClaim(game.id, now))) continue;
      settled += 1;
      seasons.add(game.seasonId);
      await syncFixtureEvents(game.id);
    } catch (error) {
      // One game that cannot be settled must not hold back the others.
      console.error(`Settling the reported result of game ${game.id} failed:`, error);
    }
  }
  for (const seasonId of seasons) {
    await syncPlayoff(seasonId).catch(error => console.error(`Play-off sync of season ${seasonId} failed:`, error));
  }
  return settled;
};

/** The claims of every unsettled game in a season, for the season manager's list. */
export const seasonClaims = async (seasonId: string) => {
  const season = await prisma.season.findUnique({ where: { id: seasonId }, select: { id: true } });
  if (!season) return null;
  const games = await prisma.game.findMany({
    where: { seasonId, resultClaims: { some: {} } },
    select: DEADLINE_FIELDS,
  });
  const confirms = await lastConfirms(games.filter(loneClaim).map(game => game.id));
  return games.map(game => ({
    gameId: game.id,
    ...claimStanding(game, confirms.get(game.id)),
    claims: game.resultClaims,
  }));
};
