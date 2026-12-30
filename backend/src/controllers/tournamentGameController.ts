import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import {
  AuthRequest,
  CreateTournamentGameRequest,
  UpdateTournamentGameRequest,
  CreateTournamentGameStatisticRequest,
  UpdateTournamentGameStatisticRequest,
  PathParams,
} from '../types/index.js';
import { advancePlayoffBracket, resolvePlayoffSeeds } from './tournamentPlayoffController.js';
import { toId, toNullableId } from '../utils/ids.js';
import { checkParts, partsWon, profileFor } from '../services/sports/profile.js';
import { tournamentGameDetail } from '../services/tournaments/gameDetail.js';
import { publicTournamentPlayerSelect } from '../services/publicView.js';

const gameInclude = {
  homeTeam: { select: { id: true, name: true, logo: true, primaryColor: true, country: true } },
  awayTeam: { select: { id: true, name: true, logo: true, primaryColor: true, country: true } },
  group: { select: { id: true, name: true } },
};

/**
 * What a saved result sets moving: the last group game fills the play-off
 * seeds, and a decided play-off game sends its teams on. The organiser's form
 * and a court's scorer link both end here.
 */
export async function afterResult(game: Parameters<typeof advancePlayoffBracket>[0]): Promise<void> {
  if (game.phase === 'GROUP' && game.status === 'COMPLETED') {
    await resolvePlayoffSeeds(game.tournamentId);
  }
  await advancePlayoffBracket(game);
}

/** Answers for a game whose statistics a scorer link keeps; true when it did. */
const keptByLink = async (gameId: string, res: Response): Promise<boolean> => {
  const game = await prisma.tournamentGame.findUnique({ where: { id: gameId }, select: { keptByLink: true } });
  if (!game?.keptByLink) return false;
  res.status(409).json({
    error: 'A scorer link keeps this game: its statistics follow from the goals recorded there',
    code: 'KEPT_BY_LINK',
  });
  return true;
};

/**
 * True when the teams and the group a game names all belong to its tournament.
 * Without this an organiser could put a game into someone else's group.
 */
const inTournament = async (
  tournamentId: string,
  teamIds: (string | null | undefined)[],
  groupId?: string | null,
): Promise<boolean> => {
  const named = [...new Set(teamIds.filter((teamId): teamId is string => !!teamId))];
  const [teams, groups] = await Promise.all([
    named.length > 0 ? prisma.tournamentTeam.count({ where: { id: { in: named }, tournamentId } }) : 0,
    groupId ? prisma.tournamentGroup.count({ where: { id: groupId, tournamentId } }) : 1,
  ]);
  return teams === named.length && groups === 1;
};

const NOT_IN_TOURNAMENT = { error: 'The teams and the group must belong to this tournament' };

// ── Games ──────────────────────────────────────────────────

export const getGamesByTournament = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { tournamentId } = req.params;
    const { phase, groupId } = req.query;

    const games = await prisma.tournamentGame.findMany({
      where: {
        tournamentId: tournamentId,
        ...(phase && { phase: phase as any }),
        ...(groupId && { groupId: groupId as string }),
      },
      include: gameInclude,
      orderBy: [{ phase: 'asc' }, { date: 'asc' }],
    });
    res.json(games);
  } catch (error) {
    console.error('Get tournament games error:', error);
    res.status(500).json({ error: 'Failed to fetch games' });
  }
};

export const getGameById = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const game = await prisma.tournamentGame.findUnique({
      where: { id: id },
      include: {
        ...gameInclude,
        statistics: {
          include: { player: { select: { ...publicTournamentPlayerSelect, team: true } } },
        },
        tournament: { select: { id: true, name: true, seriesId: true } },
      },
    });
    if (!game) { res.status(404).json({ error: 'Game not found' }); return; }
    res.json(game);
  } catch (error) {
    console.error('Get tournament game error:', error);
    res.status(500).json({ error: 'Failed to fetch game' });
  }
};

/** The public page of one tournament game. */
export const getGameDetail = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const detail = await tournamentGameDetail(req.params.id);
    if (!detail) { res.status(404).json({ error: 'Game not found' }); return; }
    res.json(detail);
  } catch (error) {
    console.error('Get tournament game detail error:', error);
    res.status(500).json({ error: 'Failed to fetch game' });
  }
};

export const createGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { tournamentId } = req.params;
    const { phase, date, location, bracketSlot, note } =
      req.body as CreateTournamentGameRequest;
    const groupId = toNullableId(req.body.groupId);
    const homeTeamId = toNullableId(req.body.homeTeamId);
    const awayTeamId = toNullableId(req.body.awayTeamId);

    if (!phase) { res.status(400).json({ error: 'Phase is required' }); return; }
    if (!(await inTournament(tournamentId, [homeTeamId, awayTeamId], groupId))) {
      res.status(400).json(NOT_IN_TOURNAMENT);
      return;
    }

    const game = await prisma.tournamentGame.create({
      data: {
        phase,
        tournamentId: tournamentId,
        groupId: groupId ?? null,
        homeTeamId: homeTeamId ?? null,
        awayTeamId: awayTeamId ?? null,
        date: date ? new Date(date) : null,
        location: location ?? null,
        bracketSlot: bracketSlot ?? null,
        note: note ?? null,
        status: 'SCHEDULED',
      },
      include: gameInclude,
    });
    res.status(201).json(game);
  } catch (error) {
    console.error('Create tournament game error:', error);
    res.status(500).json({ error: 'Failed to create game' });
  }
};

export const updateGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { date, location, status, bracketSlot, note } = req.body as UpdateTournamentGameRequest;
    let { homeScore, awayScore } = req.body as UpdateTournamentGameRequest;
    const homeTeamId = toNullableId(req.body.homeTeamId);
    const awayTeamId = toNullableId(req.body.awayTeamId);

    const existing = await prisma.tournamentGame.findUnique({
      where: { id: id },
      include: { tournament: { select: { series: { select: { sportType: true } } } } },
    });
    if (!existing) { res.status(404).json({ error: 'Game not found' }); return; }
    if (!(await inTournament(existing.tournamentId, [homeTeamId, awayTeamId]))) {
      res.status(400).json(NOT_IN_TOURNAMENT);
      return;
    }

    // Volleyball sets, as on league games: the result is the sets won.
    const profile = profileFor(existing.tournament.series.sportType);
    const parts = checkParts((req.body as UpdateTournamentGameRequest).periodScores, profile);
    if (!parts.ok) { res.status(400).json({ error: parts.error }); return; }
    if (profile.scoreIsPartsWon && parts.value) {
      const won = partsWon(parts.value);
      homeScore = won.home;
      awayScore = won.away;
    }

    // A playoff slot generated before its teams are known (seed-only, see
    // homeSeed/awaySeed) can't have a result recorded until both sides are
    // resolved to real teams — otherwise "who won" is undefined.
    if (existing.phase !== 'GROUP') {
      const effectiveHomeTeamId = homeTeamId !== undefined ? homeTeamId : existing.homeTeamId;
      const effectiveAwayTeamId = awayTeamId !== undefined ? awayTeamId : existing.awayTeamId;
      const settingResult = status === 'COMPLETED'
        || (homeScore !== undefined && homeScore !== null)
        || (awayScore !== undefined && awayScore !== null);
      if (settingResult && (effectiveHomeTeamId == null || effectiveAwayTeamId == null)) {
        res.status(400).json({ error: 'Both teams must be known before recording a playoff result' });
        return;
      }
      // A play-off game sends its winner on; a level result (two volleyball sets
      // split 1:1) would leave the next round without a team.
      const finalHome = homeScore !== undefined ? homeScore : existing.homeScore;
      const finalAway = awayScore !== undefined ? awayScore : existing.awayScore;
      const finishing = (status ?? existing.status) === 'COMPLETED';
      if (finishing && finalHome != null && finalAway != null && finalHome === finalAway && profile.scoreIsPartsWon) {
        res.status(400).json({ error: 'A play-off game needs a winner: play a deciding set', code: 'PLAYOFF_NEEDS_WINNER' });
        return;
      }
    }

    // A score typed over what a scorer link kept takes the game back by hand:
    // the link's goals go, the statistics they made stay as they are.
    const takesOver = existing.keptByLink && (
      (homeScore !== undefined && homeScore !== existing.homeScore)
      || (awayScore !== undefined && awayScore !== existing.awayScore)
      || (parts.value !== undefined && JSON.stringify(parts.value) !== JSON.stringify(existing.periodScores))
    );
    if (takesOver) await prisma.tournamentGoal.deleteMany({ where: { gameId: id } });

    const game = await prisma.tournamentGame.update({
      where: { id: id },
      data: {
        ...(takesOver && { keptByLink: false }),
        ...(homeTeamId !== undefined && { homeTeamId }),
        ...(awayTeamId !== undefined && { awayTeamId }),
        ...(homeScore !== undefined && { homeScore }),
        ...(awayScore !== undefined && { awayScore }),
        ...(parts.value !== undefined && {
          periodScores: parts.value === null ? Prisma.JsonNull : (parts.value as unknown as Prisma.InputJsonValue),
        }),
        ...(date !== undefined && { date: date ? new Date(date) : null }),
        ...(location !== undefined && { location }),
        ...(status !== undefined && { status }),
        ...(bracketSlot !== undefined && { bracketSlot }),
        ...(note !== undefined && { note }),
      },
      include: gameInclude,
    });
    await afterResult(game);
    res.json(game);
  } catch (error) {
    console.error('Update tournament game error:', error);
    res.status(500).json({ error: 'Failed to update game' });
  }
};

export const deleteGame = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.tournamentGame.delete({ where: { id: id } });
    res.json({ message: 'Game deleted' });
  } catch (error) {
    console.error('Delete tournament game error:', error);
    res.status(500).json({ error: 'Failed to delete game' });
  }
};

// ── Statistics ─────────────────────────────────────────────

export const getStatsByGame = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const stats = await prisma.tournamentGameStatistic.findMany({
      where: { gameId: id },
      include: { player: { select: { ...publicTournamentPlayerSelect, team: true } } },
    });
    res.json(stats);
  } catch (error) {
    console.error('Get tournament game stats error:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
};

export const createStatistic = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { goals, assists } = req.body as CreateTournamentGameStatisticRequest;
    const playerId = toId(req.body.playerId);
    if (!playerId) { res.status(400).json({ error: 'playerId is required' }); return; }
    if (await keptByLink(id, res)) return;

    const plays = await prisma.tournamentPlayer.count({
      where: { id: playerId, team: { OR: [{ homeGames: { some: { id } } }, { awayGames: { some: { id } } }] } },
    });
    if (plays === 0) {
      res.status(400).json({ error: 'Player\'s team is not participating in this game' });
      return;
    }

    const existing = await prisma.tournamentGameStatistic.findUnique({
      where: { gameId_playerId: { gameId: id, playerId } },
    });
    if (existing) {
      res.status(409).json({ error: 'Statistic already exists for this player in this game' });
      return;
    }

    const stat = await prisma.tournamentGameStatistic.create({
      data: { gameId: id, playerId, goals, assists },
      include: { player: true },
    });
    res.status(201).json(stat);
  } catch (error) {
    console.error('Create tournament statistic error:', error);
    res.status(500).json({ error: 'Failed to create statistic' });
  }
};

export const updateStatistic = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, statId } = req.params;
    const { goals, assists } = req.body as UpdateTournamentGameStatisticRequest;
    if (await keptByLink(id, res)) return;

    // The route checks the game, so the statistic has to be one of its own.
    const stat = await prisma.tournamentGameStatistic.update({
      where: { id: statId, gameId: id },
      data: {
        ...(goals !== undefined && { goals }),
        ...(assists !== undefined && { assists }),
      },
      include: { player: true },
    });
    res.json(stat);
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'Statistic not found' });
      return;
    }
    console.error('Update tournament statistic error:', error);
    res.status(500).json({ error: 'Failed to update statistic' });
  }
};

export const deleteStatistic = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, statId } = req.params;
    if (await keptByLink(id, res)) return;
    await prisma.tournamentGameStatistic.delete({ where: { id: statId, gameId: id } });
    res.json({ message: 'Statistic deleted' });
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'Statistic not found' });
      return;
    }
    console.error('Delete tournament statistic error:', error);
    res.status(500).json({ error: 'Failed to delete statistic' });
  }
};

export const getTopScorersByTournament = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { tournamentId } = req.params;
    const limit = parseInt(req.query.limit as string) || 10;

    const stats = await prisma.tournamentGameStatistic.findMany({
      where: { game: { tournamentId: tournamentId } },
      include: { player: { select: { ...publicTournamentPlayerSelect, team: true } } },
    });

    const playerMap = new Map<string, { player: any; goals: number; assists: number; points: number; gamesPlayed: number }>();
    for (const s of stats) {
      const existing = playerMap.get(s.playerId);
      if (existing) {
        existing.goals += s.goals ?? 0;
        existing.assists += s.assists ?? 0;
        existing.points += (s.goals ?? 0) + (s.assists ?? 0);
        existing.gamesPlayed++;
      } else {
        playerMap.set(s.playerId, {
          player: s.player,
          goals: s.goals ?? 0,
          assists: s.assists ?? 0,
          points: (s.goals ?? 0) + (s.assists ?? 0),
          gamesPlayed: 1,
        });
      }
    }

    const sorted = Array.from(playerMap.values())
      .sort((a, b) => b.points - a.points || b.goals - a.goals)
      .slice(0, limit);

    res.json(sorted);
  } catch (error) {
    console.error('Get top scorers error:', error);
    res.status(500).json({ error: 'Failed to fetch top scorers' });
  }
};
