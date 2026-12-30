import { Request, Response } from 'express';
import prisma from '../config/database.js';
import { planRequiredBody, unpaidSeason } from '../services/plans/leaguePlan.js';
import { auditSnapshot, recordAudit } from '../services/audit/record.js';
import { syncFixtureEvents } from '../services/teamEvents/mirror.js';
import { playoffResultLock, syncPlayoff } from '../services/playoff/sync.js';
import { checkParts, partsWon, profileFor } from '../services/sports/profile.js';
import {
  AuthRequest,
  CreateGameRequest,
  UpdateGameRequest,
  GenerateScheduleRequest,
  PathParams,
} from '../types/index.js';
import { Prisma, GameStatus } from '@prisma/client';
import { toId } from '../utils/ids.js';
import { listedGameWhere } from '../services/visibility.js';
import { isAdmin } from '../services/access.js';
import { gameDetail } from '../services/games/detail.js';

/** A play-off game must produce a winner; overtime and shootout goals go into the final score. */
const PLAYOFF_NEEDS_WINNER = 'A play-off game needs a winner (count overtime or shootout goals in the score)';

export const getGamesBySeasonId = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { seasonId } = req.params;
    const games = await prisma.game.findMany({
      where: { seasonId: seasonId },
      include: {
        homeTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } },
        awayTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } },
        // A play-off game has no round; its series says which stage it is.
        playoffSeries: { select: { round: true } }
      },
      // id breaks ties so undated generated games keep the order they were scheduled in
      orderBy: [{ round: 'asc' }, { date: 'asc' }, { createdAt: 'asc' }]
    });
    res.json(games);
  } catch (error) {
    console.error('Get games error:', error);
    res.status(500).json({ error: 'Failed to fetch games' });
  }
};

export const getGameById = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const game = await prisma.game.findUnique({
      where: { id: id },
      include: {
        // The league's sport decides the parts and the numbers a line keeps.
        season: { include: { league: { select: { id: true, name: true, path: true, sportType: true } } } },
        // The statistics screen colours itself by team and decides who may edit
        // which line-up, so a single game carries the colour and the manager.
        homeTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true, managerId: true } },
        awayTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true, managerId: true } }
      }
    });

    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    res.json(game);
  } catch (error) {
    console.error('Get game error:', error);
    res.status(500).json({ error: 'Failed to fetch game' });
  }
};

/** The public match page: the game, its report, players, table and meetings. */
export const getGameDetail = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const detail = await gameDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    res.json(detail);
  } catch (error) {
    console.error('Get game detail error:', error);
    res.status(500).json({ error: 'Failed to fetch game' });
  }
};

export const createGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { seasonId } = req.params;
    const { date, location, round } = req.body as CreateGameRequest;
    const homeTeamId = toId(req.body.homeTeamId);
    const awayTeamId = toId(req.body.awayTeamId);

    if (!homeTeamId || !awayTeamId) {
      res.status(400).json({ error: 'Home team and away team are required' });
      return;
    }

    if (homeTeamId === awayTeamId) {
      res.status(400).json({ error: 'Home and away teams must be different' });
      return;
    }

    const season = await prisma.season.findUnique({
      where: { id: seasonId },
      include: { league: { select: { managerId: true } } }
    });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    if (season.archivedAt) {
      res.status(400).json({ error: 'Cannot modify an archived season' });
      return;
    }

    const roundNum = round ? (typeof round === 'string' ? parseInt(round) : round) : null;

    // Validate both teams are in this season
    const teamsInSeason = await prisma.seasonTeam.findMany({
      where: {
        seasonId: seasonId,
        teamId: { in: [homeTeamId, awayTeamId] }
      }
    });
    if (teamsInSeason.length < 2) {
      res.status(400).json({ error: 'Both teams must be part of this season' });
      return;
    }

    const game = await prisma.game.create({
      data: {
        seasonId: seasonId,
        homeTeamId: homeTeamId,
        awayTeamId: awayTeamId,
        date: date ? new Date(date) : null,
        location,
        round: roundNum
      },
      include: {
        homeTeam: { select: { id: true, name: true, logo: true, path: true } },
        awayTeam: { select: { id: true, name: true, logo: true, path: true } }
      }
    });

    // A fixture created with a date is already an appointment for both sides.
    await syncFixtureEvents(game.id);

    res.status(201).json(game);
  } catch (error) {
    console.error('Create game error:', error);
    res.status(500).json({ error: 'Failed to create game' });
  }
};

export const updateGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      homeTeamId, awayTeamId, date, location,
      status, round, confirm
    } = req.body as UpdateGameRequest;
    let { homeScore, awayScore } = req.body as UpdateGameRequest;

    const existingGame = await prisma.game.findUnique({
      where: { id: id },
      include: { season: { include: { league: { select: { managerId: true, sportType: true } } } } }
    });

    if (!existingGame) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    if (existingGame.season.archivedAt) {
      res.status(400).json({ error: 'Cannot modify an archived season' });
      return;
    }

    // A confirmed game is a closed record. Reopening it is a deliberate act with
    // a reason attached, not a side effect of saving an edit. Only an admin
    // corrects one in place; the trail below still records the change.
    const correctsConfirmed = existingGame.confirmedAt != null;
    if (correctsConfirmed && !isAdmin(req.user!)) {
      res.status(409).json({
        error: 'This game is confirmed. Reopen it before making changes.',
      });
      return;
    }

    // Halves, quarters, sets: as many parts as the sport has.
    const profile = profileFor(existingGame.season.league.sportType);
    const parts = checkParts(req.body.periodScores, profile);
    if (!parts.ok) {
      res.status(400).json({ error: parts.error });
      return;
    }
    // A volleyball result is the sets won, so it follows from the sets entered.
    if (profile.scoreIsPartsWon && parts.value) {
      const won = partsWon(parts.value);
      homeScore = won.home;
      awayScore = won.away;
    }

    // Scores of a game with an event log are derived from that log. Accepting a
    // hand-edited score here would last only until the next event was recorded.
    const editsScore = [homeScore, awayScore, parts.value].some(value => value !== undefined);
    if (existingGame.eventsAuthoritative && editsScore) {
      res.status(409).json({
        error: 'This game\'s score comes from its event log. Edit the events instead.',
      });
      return;
    }

    const roundNum = round !== undefined ? (round ? (typeof round === 'string' ? parseInt(round) : round) : null) : undefined;

    // Confirming a fixture nobody has played would lock in an empty result, so
    // the flag only takes effect on a game that ends up completed.
    const confirms = !correctsConfirmed && confirm === true && (status ?? existingGame.status) === 'COMPLETED';
    const unpaid = confirms ? await unpaidSeason(existingGame.seasonId) : null;
    if (unpaid) {
      res.status(409).json(planRequiredBody(unpaid));
      return;
    }
    // A confirmed result that is no longer a played game has nothing left to confirm.
    const unconfirms = correctsConfirmed && (status ?? existingGame.status) !== 'COMPLETED';

    // As on a new game: a changed team has to play in this season. Any other
    // would get a fixture on its page and in its calendar.
    const newTeamIds = [homeTeamId, awayTeamId].filter(
      (teamId): teamId is string => !!teamId && teamId !== existingGame.homeTeamId && teamId !== existingGame.awayTeamId
    );
    if (newTeamIds.length > 0) {
      const inSeason = await prisma.seasonTeam.count({
        where: { seasonId: existingGame.seasonId, teamId: { in: newTeamIds } }
      });
      if (inSeason !== new Set(newTeamIds).size) {
        res.status(400).json({ error: 'Both teams must be part of this season' });
        return;
      }
    }

    if (existingGame.playoffSeriesId) {
      // The bracket decides who plays a play-off game.
      if ((homeTeamId && homeTeamId !== existingGame.homeTeamId) || (awayTeamId && awayTeamId !== existingGame.awayTeamId)) {
        res.status(400).json({ error: 'The teams of a play-off game come from the bracket' });
        return;
      }
      const finalHome = homeScore !== undefined ? homeScore : existingGame.homeScore;
      const finalAway = awayScore !== undefined ? awayScore : existingGame.awayScore;
      if ((confirms || (correctsConfirmed && !unconfirms)) && (finalHome == null || finalHome === finalAway)) {
        res.status(400).json({ error: PLAYOFF_NEEDS_WINNER });
        return;
      }
      const lock = correctsConfirmed ? await playoffResultLock(id) : null;
      if (lock) {
        res.status(409).json({ error: lock });
        return;
      }
    }

    const game = await prisma.game.update({
      where: { id: id },
      data: {
        ...(homeTeamId && { homeTeamId: homeTeamId }),
        ...(awayTeamId && { awayTeamId: awayTeamId }),
        // date can be explicitly cleared (null/'') when a game is postponed to an unknown date
        ...(date !== undefined && { date: date ? new Date(date) : null }),
        ...(location !== undefined && { location }),
        ...(homeScore !== undefined && { homeScore: homeScore !== null ? homeScore : null }),
        ...(awayScore !== undefined && { awayScore: awayScore !== null ? awayScore : null }),
        ...(parts.value !== undefined && {
          periodScores: parts.value === null ? Prisma.JsonNull : (parts.value as unknown as Prisma.InputJsonValue),
        }),
        ...(status && { status }),
        ...(roundNum !== undefined && { round: roundNum }),
        ...(confirms && { confirmedAt: new Date(), confirmedById: req.user?.id ?? null }),
        ...(unconfirms && { confirmedAt: null, confirmedById: null })
      },
      include: {
        homeTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true, managerId: true } },
        awayTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true, managerId: true } }
      }
    });

    if (confirms || correctsConfirmed) {
      await recordAudit({
        entityType: 'Game',
        entityId: id,
        action: confirms ? 'CONFIRM' : 'UPDATE',
        before: auditSnapshot(existingGame, [...GAME_AUDIT_FIELDS]),
        after: auditSnapshot(game, [...GAME_AUDIT_FIELDS]),
        actorId: req.user?.id ?? null,
      });
    }

    // The calendars follow a new place too, except where a team corrected its own copy.
    if (game.location !== existingGame.location) {
      await prisma.teamEvent.updateMany({
        where: { gameId: id, location: existingGame.location },
        data: { location: game.location },
      });
    }
    // Rescheduling, postponing or calling a game off all change whether - and
    // when - the two teams are expected somewhere.
    await syncFixtureEvents(game.id);
    // A confirmed result can settle the regular season (and so the seeds) or
    // decide a play-off series.
    await syncPlayoff(existingGame.seasonId);

    res.json(game);
  } catch (error) {
    console.error('Update game error:', error);
    res.status(500).json({ error: 'Failed to update game' });
  }
};

export const deleteGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id: id },
      include: { season: { include: { league: { select: { managerId: true } } } } }
    });

    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    if (game.season.archivedAt) {
      res.status(400).json({ error: 'Cannot modify an archived season' });
      return;
    }

    if (game.playoffSeriesId) {
      res.status(409).json({ error: 'Play-off games are added and removed by the bracket' });
      return;
    }

    // The mirrored calendar entries go with it. They only ever existed because
    // the fixture did, so leaving them behind would leave both teams expected
    // at a game that is no longer in the season.
    await prisma.teamEvent.deleteMany({ where: { gameId: id } });
    await prisma.game.delete({ where: { id: id } });
    // The last open regular-season game going away can settle the seeds.
    await syncPlayoff(game.seasonId);
    res.json({ message: 'Game deleted successfully' });
  } catch (error) {
    console.error('Delete game error:', error);
    res.status(500).json({ error: 'Failed to delete game' });
  }
};

export const generateSchedule = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { seasonId } = req.params;
    const { rounds: requestedRounds, withinGroups } = req.body as GenerateScheduleRequest;

    const season = await prisma.season.findUnique({
      where: { id: seasonId },
      include: {
        seasonTeams: { include: { team: true } },
        league: { select: { managerId: true } }
      }
    });

    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }


    const teams = season.seasonTeams.map(st => st.team);
    if (teams.length < 2) {
      res.status(400).json({ error: 'Need at least 2 teams to generate schedule' });
      return;
    }

    if (season.status != 'DRAFT') {
      res.status(400).json({ error: 'You can\'t reschedule ACTIVE or COMPLETED season'});
      return;
    }

    // A new schedule replaces every game of the season, play-off games included.
    if (await prisma.playoffSeries.count({ where: { seasonId } }) > 0) {
      res.status(409).json({ error: 'Delete the play-off before generating a new schedule' });
      return;
    }

    const totalRounds = requestedRounds ?? 1;
    if (!Number.isInteger(totalRounds) || totalRounds < 1) {
      res.status(400).json({ error: 'Rounds must be a positive whole number' });
      return;
    }

    // A divided season is several competitions sharing a calendar: teams meet
    // the others in their own division and nobody else. Unplaced teams form
    // their own pool rather than being paired with everyone.
    const pools: string[][] = withinGroups
      ? Object.values(
          season.seasonTeams.reduce<Record<string, string[]>>((grouped, entry) => {
            const key = entry.groupId ?? 'unplaced';
            (grouped[key] ??= []).push(entry.teamId);
            return grouped;
          }, {})
        ).filter(pool => pool.length >= 2)
      : [teams.map(team => team.id)];

    if (pools.length === 0) {
      res.status(400).json({ error: 'No division has two teams to pair' });
      return;
    }

    const scheduledGames: Prisma.GameCreateManyInput[] = [];
    let previousGame: Prisma.GameCreateManyInput | undefined;

    // Generate all pairings for each round (every team plays every other team)
    for (let round = 1; round <= totalRounds; round++) {

      const games: Prisma.GameCreateManyInput[] = [];
      const isReversed = round % 2 === 0; // Alternate home/away each round

      for (const teamIds of pools) {
      for (let i = 0; i < teamIds.length; i++) {
        for (let j = i + 1; j < teamIds.length; j++) {
          let homeTeamId = teamIds[i];
          let awayTeamId = teamIds[j];

          // Swap home/away for even rounds
          if (isReversed) {
            [homeTeamId, awayTeamId] = [awayTeamId, homeTeamId];
          }

          games.push({
            seasonId: seasonId,
            homeTeamId,
            awayTeamId,
            date: null,
            round,
            status: 'SCHEDULED' as GameStatus
          });
        }
      }
      }

      // Order within the round, carrying the previous round's last game over so
      // no team plays back to back across the round boundary either.
      const orderedRound = orderGamesWithRest(games, previousGame);
      previousGame = orderedRound[orderedRound.length - 1];
      scheduledGames.push(...orderedRound);
    }

    // Games are read back in insertion order, so the delete and the insert have
    // to succeed or fail together to avoid leaving a half-generated schedule.
    await prisma.$transaction([
      prisma.game.deleteMany({ where: { seasonId: seasonId } }),
      prisma.game.createMany({ data: scheduledGames })
    ]);


    const createdGames = await prisma.game.findMany({
      where: { seasonId: seasonId },
      include: {
        homeTeam: { select: { id: true, name: true, logo: true, path: true } },
        awayTeam: { select: { id: true, name: true, logo: true, path: true } }
      },
      orderBy: [{ round: 'asc' }, { createdAt: 'asc' }]
    });

    // Generated fixtures normally have no date yet, so this usually creates
    // nothing. It matters when a schedule is regenerated over dated games.
    for (const created of createdGames) {
      await syncFixtureEvents(created.id);
    }

    res.status(201).json({
      message: `Generated ${createdGames.length} games across ${totalRounds} round(s)`,
      games: createdGames
    });
  } catch (error) {
    console.error('Generate schedule error:', error);
    res.status(500).json({ error: 'Failed to generate schedule' });
  }
};

type ScheduledGame = Prisma.GameCreateManyInput;

const sharesTeam = (a: ScheduledGame, b: ScheduledGame): boolean =>
  a.homeTeamId === b.homeTeamId ||
  a.homeTeamId === b.awayTeamId ||
  a.awayTeamId === b.homeTeamId ||
  a.awayTeamId === b.awayTeamId;

function fisherYatesShuffle<T>(array: T[]): T[] {
  const shuffled = [...array];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

/**
 * Orders games so that, where possible, no team plays two games in a row.
 *
 * Greedy pass: repeatedly take the game that doesn't reuse a team from the
 * previous game, preferring the one whose teams still have the most games left
 * (the most constrained ones, which get harder to place the longer they wait).
 * A team with too many games left can make some clashes unavoidable, so a
 * repair pass then swaps the leftovers out where a swap actually helps.
 *
 * `previousGame` is the game that comes immediately before this batch (the
 * previous round's last game), so the round boundary is checked as well.
 */
function orderGamesWithRest(games: ScheduledGame[], previousGame?: ScheduledGame): ScheduledGame[] {
  const remaining = fisherYatesShuffle(games);

  const gamesLeftByTeam = new Map<string, number>();
  const addGamesLeft = (teamId: string, delta: number): void => {
    gamesLeftByTeam.set(teamId, (gamesLeftByTeam.get(teamId) ?? 0) + delta);
  };
  for (const game of remaining) {
    addGamesLeft(game.homeTeamId, 1);
    addGamesLeft(game.awayTeamId, 1);
  }

  const ordered: ScheduledGame[] = [];
  let previous = previousGame;

  while (remaining.length > 0) {
    let bestIndex = -1;
    let bestScore = -1;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      if (previous && sharesTeam(previous, candidate)) continue;

      const score =
        (gamesLeftByTeam.get(candidate.homeTeamId) ?? 0) +
        (gamesLeftByTeam.get(candidate.awayTeamId) ?? 0);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }

    // Every remaining game reuses a team from the previous one: clash is unavoidable here.
    if (bestIndex === -1) bestIndex = 0;

    const [next] = remaining.splice(bestIndex, 1);
    addGamesLeft(next.homeTeamId, -1);
    addGamesLeft(next.awayTeamId, -1);
    ordered.push(next);
    previous = next;
  }

  return repairClashes(ordered, previousGame);
}

/**
 * Swaps games that still share a team with their neighbour, keeping only the
 * swaps that lower the number of clashes around the two positions touched.
 */
function repairClashes(games: ScheduledGame[], previousGame?: ScheduledGame): ScheduledGame[] {
  const repaired = [...games];

  // Clash on the boundary between position index - 1 and index.
  const boundaryClash = (index: number): number => {
    const before = index === 0 ? previousGame : repaired[index - 1];
    const after = repaired[index];
    if (!before || !after) return 0;
    return sharesTeam(before, after) ? 1 : 0;
  };

  const clashesAround = (i: number, j: number): number => {
    const boundaries = new Set([i, i + 1, j, j + 1].filter(b => b < repaired.length));
    let total = 0;
    for (const boundary of boundaries) total += boundaryClash(boundary);
    return total;
  };

  for (let i = 0; i < repaired.length; i++) {
    if (boundaryClash(i) === 0) continue;

    for (let j = 0; j < repaired.length; j++) {
      if (j === i) continue;

      const before = clashesAround(i, j);
      [repaired[i], repaired[j]] = [repaired[j], repaired[i]];

      if (clashesAround(i, j) < before) break;
      [repaired[i], repaired[j]] = [repaired[j], repaired[i]];
    }
  }

  return repaired;
}

/** The fields of a game the trail keeps on each administrative change. */
const GAME_AUDIT_FIELDS = [
  'homeScore', 'awayScore', 'periodScores', 'status', 'date', 'location', 'confirmedAt', 'eventsAuthoritative',
] as const;

/**
 * Closes a match report. After this the score, the statistics and the event log
 * are all read-only, so the table behind them cannot quietly change once results
 * have been published.
 */
export const confirmGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const game = await prisma.game.findUnique({
      where: { id },
      include: { season: { select: { archivedAt: true } } },
    });
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    if (game.season.archivedAt) {
      res.status(400).json({ error: 'Cannot modify an archived season' });
      return;
    }
    if (game.confirmedAt) {
      res.status(409).json({ error: 'This game is already confirmed' });
      return;
    }
    // Confirming a fixture nobody has played would lock in an empty result.
    if (game.status !== 'COMPLETED') {
      res.status(400).json({ error: 'Only a completed game can be confirmed' });
      return;
    }
    if (game.playoffSeriesId && (game.homeScore == null || game.homeScore === game.awayScore)) {
      res.status(400).json({ error: PLAYOFF_NEEDS_WINNER });
      return;
    }
    const unpaid = await unpaidSeason(game.seasonId);
    if (unpaid) {
      res.status(409).json(planRequiredBody(unpaid));
      return;
    }

    const confirmed = await prisma.$transaction(async tx => {
      const updated = await tx.game.update({
        where: { id },
        data: { confirmedAt: new Date(), confirmedById: req.user?.id ?? null },
      });
      await recordAudit(
        {
          entityType: 'Game',
          entityId: id,
          action: 'CONFIRM',
          before: auditSnapshot(game, [...GAME_AUDIT_FIELDS]),
          after: auditSnapshot(updated, [...GAME_AUDIT_FIELDS]),
          actorId: req.user?.id ?? null,
        },
        tx
      );
      return updated;
    });
    await syncPlayoff(game.seasonId);

    res.json(confirmed);
  } catch (error) {
    console.error('Confirm game error:', error);
    res.status(500).json({ error: 'Failed to confirm the game' });
  }
};

/**
 * Reopens a confirmed report so it can be corrected. The reason is required:
 * a published result changing after the fact is exactly the case the trail
 * exists to explain.
 */
export const reopenGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reason } = req.body as { reason?: string };

    if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
      res.status(400).json({ error: 'A reason is required to reopen a confirmed game' });
      return;
    }

    const game = await prisma.game.findUnique({
      where: { id },
      include: { season: { select: { archivedAt: true } } },
    });
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    if (game.season.archivedAt) {
      res.status(400).json({ error: 'Cannot modify an archived season' });
      return;
    }
    if (!game.confirmedAt) {
      res.status(409).json({ error: 'This game is not confirmed' });
      return;
    }
    const lock = await playoffResultLock(id);
    if (lock) {
      res.status(409).json({ error: lock });
      return;
    }

    const reopened = await prisma.$transaction(async tx => {
      const updated = await tx.game.update({
        where: { id },
        data: { confirmedAt: null, confirmedById: null },
      });
      await recordAudit(
        {
          entityType: 'Game',
          entityId: id,
          action: 'REOPEN',
          before: auditSnapshot(game, [...GAME_AUDIT_FIELDS]),
          after: auditSnapshot(updated, [...GAME_AUDIT_FIELDS]),
          reason: reason.trim(),
          actorId: req.user?.id ?? null,
        },
        tx
      );
      return updated;
    });
    await syncPlayoff(game.seasonId);

    res.json(reopened);
  } catch (error) {
    console.error('Reopen game error:', error);
    res.status(500).json({ error: 'Failed to reopen the game' });
  }
};

/**
 * The administrative trail for one game: confirmations, reopenings and every
 * correction made to its report.
 */
export const getGameAudit = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Changes to the report are recorded against the game, not against each
    // event: the auditable thing is the result, and an event that was deleted
    // has no id left to look it up by.
    const entries = await prisma.auditLog.findMany({
      where: { entityType: 'Game', entityId: id },
      include: { actor: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json(entries);
  } catch (error) {
    console.error('Get game audit error:', error);
    res.status(500).json({ error: 'Failed to fetch the audit trail' });
  }
};

/**
 * Every fixture in the app, across seasons — what the public match list reads.
 *
 * `scope` picks the three ways people actually look at a schedule: what is
 * being played now, what is next, and what has finished. Results read newest
 * first; the other two read soonest first. A date range narrows any of them.
 */
export const getPublicGames = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { from, to, seasonId, leagueId, teamId, scope } = req.query as Record<string, string | undefined>;
    const take = Math.min(parseInt(req.query.take as string) || 50, 200);
    const skip = parseInt(req.query.skip as string) || 0;

    const view = scope ?? 'upcoming';
    const now = new Date();

    const scoped: Prisma.GameWhereInput =
      view === 'live' ? { status: GameStatus.IN_PROGRESS }
      : view === 'results' ? { status: GameStatus.COMPLETED }
      : view === 'all' ? {}
      : {
          status: { in: [GameStatus.SCHEDULED, GameStatus.IN_PROGRESS] },
          // An undated fixture is scheduled but not yet placed, so it is not
          // "upcoming" — it would sort ahead of everything with a null date.
          date: { gte: from ? new Date(from) : now }
        };

    const filters: Prisma.GameWhereInput = {
      ...scoped,
      ...(seasonId && { seasonId }),
      ...(leagueId && { season: { leagueId } }),
      ...(teamId && { OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }] }),
      ...((from || to) && view !== 'upcoming' && {
        date: {
          ...(from && { gte: new Date(from) }),
          ...(to && { lte: new Date(to) })
        }
      }),
      ...(to && view === 'upcoming' && { date: { gte: from ? new Date(from) : now, lte: new Date(to) } }),
    };
    const where: Prisma.GameWhereInput = { AND: [filters, listedGameWhere(req.user)] };

    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where,
        include: {
          homeTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } },
          awayTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } },
          season: {
            select: {
              id: true,
              name: true,
              path: true,
              league: { select: { id: true, name: true, path: true, sportType: true } }
            }
          }
        },
        orderBy: view === 'results'
          ? [{ date: 'desc' }, { createdAt: 'desc' }]
          : [{ date: 'asc' }, { createdAt: 'asc' }],
        take,
        skip
      }),
      prisma.game.count({ where })
    ]);

    res.json({ items: games, total });
  } catch (error) {
    console.error('Get public games error:', error);
    res.status(500).json({ error: 'Failed to fetch games' });
  }
};
