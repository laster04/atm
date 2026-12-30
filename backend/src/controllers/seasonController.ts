import { Request, Response } from 'express';
import prisma from '../config/database.js';
import { takesApplications } from '../services/registrationState.js';
import {
  AuthRequest,
  LiveProjection,
  CreateSeasonRequest,
  UpdateSeasonRequest,
  Standing,
  TeamStanding,
  StandingTeamRef,
  PathParams,
} from '../types/index.js';
import { Prisma } from '@prisma/client';
import { toId } from '../utils/ids.js';
import { canAddTeams, canManageLeague, isAdmin, TEAM_NOT_YOURS } from '../services/access.js';
import { publicManagerSelect } from '../services/publicView.js';
import {
  assertSeasonTeamSlot,
  seasonCoverage,
  SeasonTeamLimitError,
  seasonTeamLimitBody,
  TrialTooLongError,
  trialEndLimit,
} from '../services/plans/leaguePlan.js';
import { isVisibility, listedSeasonInLeagueWhere, listedSeasonWhere } from '../services/visibility.js';
import { computeTable } from '../services/standings/compute.js';
import { COUNTS_TOWARD_TABLE, PENDING_RESULTS, countsTowardTable } from '../services/standings/filters.js';
import { ScoringPolicy, checkScoringOverride } from '../services/scoring/policy.js';
import { policyFromRows, resolveSeasonPolicy } from '../services/scoring/resolve.js';
import { STAT_KEYS, type StatKey } from '../services/sports/profile.js';
import { freezePlayoff, unfinishedSeries } from '../services/playoff/archive.js';

type StandingGame = {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  /** Set scores of a volleyball game: they tell a 3:2 from a 3:1 and add up the balls. */
  periodScores?: unknown;
  /**
   * Only read for pending games, to tell one being played from one played and
   * waiting to be confirmed. The two look the same to the table and different
   * to a reader.
   */
  status?: string;
};

/**
 * Season standings are a thin adapter over the shared table service: it owns how
 * results become points and how ties break, this owns only the Standing shape
 * the season API has always returned. The policy comes from the season/league,
 * so "two points for a win" is no longer a fact of this file.
 *
 * `pending` are results that do not count yet: games being played, and games
 * played but not confirmed. They never touch the official table; they are used
 * to work out where each team would stand once they are settled, which is what
 * the live view shows.
 */
export function computeStandings(
  teams: StandingTeamRef[],
  games: StandingGame[],
  policy: ScoringPolicy,
  pending: StandingGame[] = []
): Standing[] {
  const official = computeTable(teams, games, policy);

  // A game with nothing on the scoreboard yet says nothing about where anyone
  // would finish, so it is left out rather than counted as a goalless draw.
  const scored = pending.filter(game => game.homeScore != null && game.awayScore != null);
  const projected = scored.length > 0 ? computeTable(teams, [...games, ...scored], policy) : null;

  const projectedByTeam = new Map(
    (projected ?? []).map((row, index) => [row.teamId, { row, rank: index + 1 }])
  );
  const teamsIn = (predicate: (game: StandingGame) => boolean) =>
    new Set(
      scored
        .filter(predicate)
        .flatMap(game => [game.homeTeamId, game.awayTeamId])
        .filter((id): id is string => id != null)
    );

  const playing = teamsIn(game => game.status !== 'COMPLETED');
  const awaiting = teamsIn(game => game.status === 'COMPLETED');

  return official.map((row, index) => {
    const rank = index + 1;
    const ahead = projectedByTeam.get(row.teamId);

    const live: LiveProjection | null = ahead
      ? {
          rank: ahead.rank,
          points: ahead.row.points,
          played: ahead.row.played,
          // Positive means climbing: rank 4 becoming rank 2 is a gain of two.
          movement: rank - ahead.rank,
        }
      : null;

    return {
      team: row.team,
      played: row.played,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      goalDifference: row.goalDifference,
      points: row.points,
      otWins: row.otWins,
      otLosses: row.otLosses,
      partPointsFor: row.partPointsFor,
      partPointsAgainst: row.partPointsAgainst,
      rank,
      inPlay: playing.has(row.teamId),
      awaitingConfirmation: awaiting.has(row.teamId),
      live,
    };
  });
}

export const getAllSeasons = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const seasons = await prisma.season.findMany({
      where: listedSeasonWhere(req.user),
      include: {
        league: { select: { id: true, name: true, path: true, sportType: true, logo: true, managerId: true, visibility: true } },
        _count: { select: { seasonTeams: true, games: true } },
        registrationWindow: { select: { open: true, deadline: true } },
      },
      orderBy: { startDate: 'desc' }
    });

    // The list badges seasons that take team applications right now.
    res.json(seasons.map(({ registrationWindow, ...season }) => ({
      ...season,
      registrationOpen: takesApplications(registrationWindow, season.archivedAt !== null),
    })));
  } catch (error) {
    console.error('Get seasons error:', error);
    res.status(500).json({ error: 'Failed to fetch seasons' });
  }
};

export const getMySeasons = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const seasons = await prisma.season.findMany({
      where: { league: { managerId: req.user!.id } },
      include: {
        league: { select: { id: true, name: true, path: true, sportType: true, logo: true, managerId: true, visibility: true } },
        _count: { select: { seasonTeams: true, games: true } }
      },
      orderBy: { startDate: 'desc' }
    });
    res.json(seasons);
  } catch (error) {
    console.error('Get my seasons error:', error);
    res.status(500).json({ error: 'Failed to fetch seasons' });
  }
};

export const getSeasonById = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const season = await prisma.season.findUnique({
      where: { id: id },
      include: {
        league: { select: { id: true, name: true, path: true, sportType: true, logo: true, description: true, managerId: true, visibility: true } },
        seasonTeams: {
          include: {
            team: {
              include: {
                _count: { select: { players: true } },
                manager: { select: publicManagerSelect }
              }
            }
          }
        },
        _count: { select: { games: true } }
      }
    });

    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    // Map seasonTeams to flat teams array for backward compatibility
    const { seasonTeams, ...seasonData } = season;
    const teams = seasonTeams.map(st => st.team);
    res.json({ ...seasonData, teams });
  } catch (error) {
    console.error('Get season error:', error);
    res.status(500).json({ error: 'Failed to fetch season' });
  }
};

export const createSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, startDate, endDate, status, visibility } = req.body as CreateSeasonRequest;
    const leagueId = toId(req.body.leagueId);

    if (!name || !leagueId || !startDate || !endDate) {
      res.status(400).json({ error: 'Name, league, start date, and end date are required' });
      return;
    }
    if (visibility !== undefined && !isVisibility(visibility)) {
      res.status(400).json({ error: 'Invalid visibility' });
      return;
    }

    // Verify league exists
    const league = await prisma.league.findUnique({ where: { id: leagueId } });
    if (!league) {
      res.status(400).json({ error: 'League not found' });
      return;
    }

    if (!(await canManageLeague(req.user!, leagueId))) {
      res.status(403).json({ error: 'Not authorized to create seasons in this league' });
      return;
    }

    // How the season is paid for is decided now and kept (League plan).
    const season = await prisma.$transaction(async (tx) => {
      const plan = await seasonCoverage(tx, { leagueId, endDate: new Date(endDate) });
      return tx.season.create({
        data: {
          name,
          leagueId,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          status: status || 'DRAFT',
          plan,
          // Left out, the season starts unlisted and waits to be published.
          ...(visibility && { visibility })
        },
        include: {
          league: { select: { id: true, name: true, path: true, sportType: true, logo: true, managerId: true, visibility: true } },
          _count: { select: { seasonTeams: true, games: true } }
        }
      });
    });

    res.status(201).json(season);
  } catch (error) {
    if (error instanceof TrialTooLongError) {
      res.status(400).json({ error: error.message, code: error.code, latestEnd: error.latestEnd });
      return;
    }
    console.error('Create season error:', error);
    res.status(500).json({ error: 'Failed to create season' });
  }
};

export const updateSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, startDate, endDate, status, visibility, autoConfirmAgreed } = req.body as UpdateSeasonRequest;
    const leagueId = toId(req.body.leagueId);

    if (visibility !== undefined && !isVisibility(visibility)) {
      res.status(400).json({ error: 'Invalid visibility' });
      return;
    }
    if (autoConfirmAgreed !== undefined && typeof autoConfirmAgreed !== 'boolean') {
      res.status(400).json({ error: 'autoConfirmAgreed must be true or false' });
      return;
    }
    // The season's own scoring, or null to inherit the league's again.
    const scoring = checkScoringOverride(req.body.scoring);
    if (!scoring.ok) {
      res.status(400).json({ error: scoring.error });
      return;
    }

    const existingSeason = await prisma.season.findUnique({
      where: { id: id },
      include: { league: { select: { managerId: true } } }
    });
    if (!existingSeason) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    // Archived seasons are a permanent record: name/dates can still be edited, but not status or league.
    // Compare against the stored value (not just presence) since the edit form always resubmits the full payload.
    if (existingSeason.archivedAt) {
      const changesStatus = status !== undefined && status !== existingSeason.status;
      const changesLeague = leagueId !== undefined && leagueId !== existingSeason.leagueId;
      if (changesStatus || changesLeague) {
        res.status(400).json({ error: 'Cannot change the status or league of an archived season' });
        return;
      }
    }

    // The free season cannot be stretched past its 12 months.
    if (existingSeason.plan === 'TRIAL' && endDate) {
      const latestEnd = trialEndLimit(existingSeason.createdAt);
      if (new Date(endDate) > latestEnd) {
        const tooLong = new TrialTooLongError(latestEnd);
        res.status(400).json({ error: tooLong.message, code: tooLong.code, latestEnd });
        return;
      }
    }

    // If changing league, verify it exists and user has access
    if (leagueId) {
      const league = await prisma.league.findUnique({ where: { id: leagueId } });
      if (!league) {
        res.status(400).json({ error: 'League not found' });
        return;
      }
      if (!(await canManageLeague(req.user!, leagueId))) {
        res.status(403).json({ error: 'Not authorized to move season to this league' });
        return;
      }
    }

    const season = await prisma.season.update({
      where: { id: id },
      data: {
        ...(name && { name }),
        ...(leagueId && { leagueId }),
        ...(startDate && { startDate: new Date(startDate) }),
        ...(endDate && { endDate: new Date(endDate) }),
        ...(status && { status }),
        ...(visibility && { visibility }),
        ...(autoConfirmAgreed !== undefined && { autoConfirmAgreed }),
        ...(scoring.value !== undefined && {
          scoring: scoring.value === null ? Prisma.JsonNull : (scoring.value as Prisma.InputJsonValue),
        })
      },
      include: {
        league: { select: { id: true, name: true, path: true, sportType: true, logo: true, managerId: true, visibility: true } },
        _count: { select: { seasonTeams: true, games: true } }
      }
    });

    res.json(season);
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'Season not found' });
      return;
    }
    console.error('Update season error:', error);
    res.status(500).json({ error: 'Failed to update season' });
  }
};

export const deleteSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    // Archived seasons are a permanent record and can never be deleted, regardless of role
    const seasonToDelete = await prisma.season.findUnique({ where: { id: id } });
    if (!seasonToDelete) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }
    if (seasonToDelete.archivedAt) {
      res.status(400).json({ error: 'Cannot delete an archived season' });
      return;
    }

    // Only an admin may delete a season that has already started.
    if (!isAdmin(req.user!) && new Date(seasonToDelete.startDate) <= new Date()) {
      res.status(403).json({ error: 'Cannot delete a season that has already started' });
      return;
    }

    await prisma.season.delete({ where: { id: id } });
    res.json({ message: 'Season deleted successfully' });
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'Season not found' });
      return;
    }
    console.error('Delete season error:', error);
    res.status(500).json({ error: 'Failed to delete season' });
  }
};

export const getSeasonStandings = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const seasonId = id;

    const season = await prisma.season.findUnique({
      where: { id: seasonId },
      select: { id: true, scoring: true, league: { select: { scoring: true, sportType: true } } },
    });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    const seasonTeams = await prisma.seasonTeam.findMany({
      where: { seasonId },
      include: { team: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } } }
    });
    const teams = seasonTeams.map(st => st.team);

    const [games, pending] = await Promise.all([
      prisma.game.findMany({ where: { seasonId, ...COUNTS_TOWARD_TABLE } }),
      prisma.game.findMany({ where: { seasonId, ...PENDING_RESULTS } }),
    ]);

    const standings = computeStandings(
      teams,
      games,
      policyFromRows(season, season.league, 'LEAGUE'),
      pending
    );

    res.json(standings);
  } catch (error) {
    console.error('Get standings error:', error);
    res.status(500).json({ error: 'Failed to fetch standings' });
  }
};

export const getTeamStanding = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id, teamId } = req.params;
    const seasonId = id;
    const teamIdNum = teamId;

    const season = await prisma.season.findUnique({ where: { id: seasonId } });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    const seasonTeamEntry = await prisma.seasonTeam.findUnique({
      where: { seasonId_teamId: { seasonId, teamId: teamIdNum } },
      include: { team: { select: { id: true, name: true, logo: true, path: true } } }
    });

    if (!seasonTeamEntry) {
      res.status(404).json({ error: 'Team not found in this season' });
      return;
    }

    const team = seasonTeamEntry.team;

    const allSeasonTeams = await prisma.seasonTeam.findMany({
      where: { seasonId },
      include: { team: { select: { id: true, name: true, logo: true, path: true } } }
    });
    const allTeams = allSeasonTeams.map(st => st.team);

    const games = await prisma.game.findMany({
      where: { seasonId, ...COUNTS_TOWARD_TABLE }
    });

    // Calculate standings for all teams to determine rank
    const allStandings = computeStandings(allTeams, games, await resolveSeasonPolicy(seasonId));

    const rank = allStandings.findIndex(s => s.team.id === teamIdNum) + 1;
    const teamStanding = allStandings.find(s => s.team.id === teamIdNum);

    const response: TeamStanding = {
      ...teamStanding!,
      rank,
      totalTeams: allTeams.length
    };

    res.json(response);
  } catch (error) {
    console.error('Get team standing error:', error);
    res.status(500).json({ error: 'Failed to fetch team standing' });
  }
};

export const archiveSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const seasonId = id;

    const season = await prisma.season.findUnique({
      where: { id: seasonId },
      include: { league: { select: { managerId: true, scoring: true, sportType: true } } }
    });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    // Resolved before the transaction: the archive must freeze the table exactly
    // as the season was scored, not as the sport default happens to score today.
    const archivePolicy = policyFromRows(season, season.league, 'LEAGUE');

    if (season.status !== 'COMPLETED') {
      res.status(400).json({ error: 'Only completed seasons can be archived' });
      return;
    }
    if (season.archivedAt) {
      res.status(400).json({ error: 'Season is already archived' });
      return;
    }

    // Archiving freezes the table and deletes the games behind it. An
    // unconfirmed result counts for nothing, so archiving now would drop it
    // without it ever having reached the standings.
    const unconfirmed = await prisma.game.count({
      where: { seasonId, status: 'COMPLETED', confirmedAt: null },
    });
    if (unconfirmed > 0) {
      res.status(400).json({
        error: `${unconfirmed} played ${unconfirmed === 1 ? 'game is' : 'games are'} not confirmed. Confirm them before archiving, or their results will be lost.`,
      });
      return;
    }

    // The play-off is part of the season: archiving mid-way would freeze an
    // unfinished bracket for good.
    const unfinished = await unfinishedSeries(seasonId);
    if (unfinished > 0) {
      res.status(400).json({
        error: 'The play-off is not finished. Play it out, or delete it if it has no results, before archiving.',
        code: 'PLAYOFF_UNFINISHED',
      });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Before the games go: the bracket keeps its series scores (services/playoff/archive).
      await freezePlayoff(tx, seasonId);

      const seasonTeams = await tx.seasonTeam.findMany({
        where: { seasonId },
        include: { team: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } } }
      });
      const teams = seasonTeams.map(st => st.team);

      // Every game in the season is removed on archive, but only COMPLETED games count toward standings
      const allGames = await tx.game.findMany({ where: { seasonId } });
      const completedGames = allGames.filter(countsTowardTable);
      // What the season's overview counts as played, play-off included.
      const playedGames = allGames.filter(g => g.status === 'COMPLETED');
      const standings = computeStandings(teams, completedGames, archivePolicy);

      if (standings.length > 0) {
        await tx.seasonArchiveStanding.createMany({
          data: standings.map((s, idx) => ({
            seasonId,
            teamId: s.team.id,
            teamName: s.team.name,
            teamLogo: s.team.logo,
            teamPrimaryColor: s.team.primaryColor ?? null,
            rank: idx + 1,
            played: s.played,
            wins: s.wins,
            draws: s.draws,
            losses: s.losses,
            goalsFor: s.goalsFor,
            goalsAgainst: s.goalsAgainst,
            points: s.points,
            otWins: s.otWins,
            otLosses: s.otLosses,
            partPointsFor: s.partPointsFor,
            partPointsAgainst: s.partPointsAgainst
          }))
        });
      }

      const gameIds = allGames.map(g => g.id);
      const stats = gameIds.length > 0
        ? await tx.playerGameStatistic.findMany({
            where: { gameId: { in: gameIds } },
            include: { player: { include: { team: true } } }
          })
        : [];

      const playerAgg = new Map<string, {
        playerId: string;
        playerName: string;
        playerNumber: number | null;
        teamId: string;
        teamName: string;
        gamesPlayed: number;
        totals: Record<StatKey, number>;
      }>();

      for (const stat of stats) {
        const entry = playerAgg.get(stat.playerId) ?? {
          playerId: stat.player.id,
          playerName: stat.player.name,
          playerNumber: stat.player.number,
          teamId: stat.player.team.id,
          teamName: stat.player.team.name,
          gamesPlayed: 0,
          totals: Object.fromEntries(STAT_KEYS.map(key => [key, 0])) as Record<StatKey, number>,
        };
        for (const key of STAT_KEYS) entry.totals[key] += stat[key] ?? 0;
        entry.gamesPlayed += 1;
        playerAgg.set(stat.playerId, entry);
      }

      if (playerAgg.size > 0) {
        await tx.seasonArchivePlayerStat.createMany({
          data: Array.from(playerAgg.values()).map(p => ({
            seasonId,
            playerId: p.playerId,
            playerName: p.playerName,
            playerNumber: p.playerNumber,
            teamId: p.teamId,
            teamName: p.teamName,
            gamesPlayed: p.gamesPlayed,
            ...p.totals,
          }))
        });
      }

      // Verify the copy before touching any live rows
      const archivedStandingCount = await tx.seasonArchiveStanding.count({ where: { seasonId } });
      const archivedPlayerStatCount = await tx.seasonArchivePlayerStat.count({ where: { seasonId } });
      if (archivedStandingCount !== standings.length) {
        throw new Error('Archive verification failed: standings row count mismatch');
      }
      if (archivedPlayerStatCount !== playerAgg.size) {
        throw new Error('Archive verification failed: player stat row count mismatch');
      }
      // Every number a line can carry must survive the copy, whatever the sport.
      const agg = Array.from(playerAgg.values());
      for (const key of STAT_KEYS) {
        const source = stats.reduce((sum, s) => sum + (s[key] ?? 0), 0);
        const archived = agg.reduce((sum, p) => sum + p.totals[key], 0);
        if (source !== archived) {
          throw new Error(`Archive verification failed: ${key} total mismatch`);
        }
      }

      // Verified — now safe to delete the live season-scoped rows
      await tx.playerGameStatistic.deleteMany({ where: { gameId: { in: gameIds } } });
      // The fixtures mirrored into team calendars go with them. The foreign key
      // only nulls itself, which would strand every archived fixture in the
      // calendar of both teams that played it.
      await tx.teamEvent.deleteMany({ where: { gameId: { in: gameIds } } });
      await tx.game.deleteMany({ where: { seasonId } });
      await tx.seasonTeam.deleteMany({ where: { seasonId } });

      return tx.season.update({
        where: { id: seasonId },
        data: {
          archivedAt: new Date(),
          archivedGames: playedGames.length,
          archivedGoals: playedGames.reduce((sum, g) => sum + (g.homeScore ?? 0) + (g.awayScore ?? 0), 0),
        },
        include: {
          league: { select: { id: true, name: true, path: true, sportType: true, logo: true, managerId: true, visibility: true } },
          _count: { select: { seasonTeams: true, games: true } }
        }
      });
    }, { timeout: 15000 });

    res.json({ message: 'Season archived successfully', season: updated });
  } catch (error) {
    console.error('Archive season error:', error);
    res.status(500).json({ error: (error as Error).message || 'Failed to archive season' });
  }
};

export const getArchivedStandings = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const seasonId = id;

    const season = await prisma.season.findUnique({ where: { id: seasonId } });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    const rows = await prisma.seasonArchiveStanding.findMany({
      where: { seasonId },
      include: { team: { select: { path: true } } },
      orderBy: { rank: 'asc' }
    });

    const standings: TeamStanding[] = rows.map(row => ({
      team: {
        id: row.teamId ?? `archived-${row.id}`,
        name: row.teamName,
        logo: row.teamLogo,
        primaryColor: row.teamPrimaryColor,
        path: row.team?.path ?? null
      },
      played: row.played,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      goalDifference: row.goalsFor - row.goalsAgainst,
      points: row.points,
      otWins: row.otWins,
      otLosses: row.otLosses,
      partPointsFor: row.partPointsFor,
      partPointsAgainst: row.partPointsAgainst,
      rank: row.rank,
      // An archived season is finished: nothing is being played and there is
      // nothing left for the table to project.
      inPlay: false,
      awaitingConfirmation: false,
      live: null,
      totalTeams: rows.length
    }));

    res.json(standings);
  } catch (error) {
    console.error('Get archived standings error:', error);
    res.status(500).json({ error: 'Failed to fetch archived standings' });
  }
};

// Teams that participated in a completed season, usable as a source when setting up a new season.
// For an archived season the live SeasonTeam rows are gone, so the team list is reconstructed from
// the archived standings snapshot instead (teams that were later deleted independently are skipped).
export const getCopyableTeams = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const seasonId = id;

    const season = await prisma.season.findUnique({ where: { id: seasonId } });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }
    if (season.status !== 'COMPLETED') {
      res.status(400).json({ error: 'Only completed seasons can be used as a source' });
      return;
    }

    let teamIds: string[];
    if (season.archivedAt) {
      const rows = await prisma.seasonArchiveStanding.findMany({
        where: { seasonId, teamId: { not: null } },
        select: { teamId: true }
      });
      teamIds = Array.from(new Set(rows.map(r => r.teamId as string)));
    } else {
      const rows = await prisma.seasonTeam.findMany({ where: { seasonId }, select: { teamId: true } });
      teamIds = rows.map(r => r.teamId);
    }

    const teams = await prisma.team.findMany({
      where: { id: { in: teamIds } },
      include: { _count: { select: { players: true } } },
      orderBy: { name: 'asc' }
    });

    res.json(teams);
  } catch (error) {
    console.error('Get copyable teams error:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
};

export const copyTeamsToSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const seasonId = id;
    const rawTeamIds = (req.body as { teamIds?: unknown[] }).teamIds;

    if (!Array.isArray(rawTeamIds) || rawTeamIds.length === 0) {
      res.status(400).json({ error: 'teamIds is required' });
      return;
    }

    const teamIds = rawTeamIds.map(toId);
    if (teamIds.some((teamId) => teamId === undefined)) {
      res.status(400).json({ error: 'One or more teams not found' });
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

    const uniqueTeamIds = Array.from(new Set(teamIds as string[]));
    const existingTeamCount = await prisma.team.count({ where: { id: { in: uniqueTeamIds } } });
    if (existingTeamCount !== uniqueTeamIds.length) {
      res.status(400).json({ error: 'One or more teams not found' });
      return;
    }

    if (!(await canAddTeams(req.user!, uniqueTeamIds))) {
      res.status(403).json(TEAM_NOT_YOURS);
      return;
    }

    await prisma.$transaction(async (tx) => {
      const already = await tx.seasonTeam.count({ where: { seasonId, teamId: { in: uniqueTeamIds } } });
      await assertSeasonTeamSlot(tx, seasonId, uniqueTeamIds.length - already);
      await tx.seasonTeam.createMany({
        data: uniqueTeamIds.map(teamId => ({ seasonId, teamId })),
        skipDuplicates: true
      });
    });

    const teams = await prisma.team.findMany({
      where: { id: { in: uniqueTeamIds } },
      include: { _count: { select: { players: true } } },
      orderBy: { name: 'asc' }
    });

    res.status(201).json({ message: 'Teams added to season successfully', teams });
  } catch (error) {
    if (error instanceof SeasonTeamLimitError) {
      res.status(409).json(seasonTeamLimitBody(error));
      return;
    }
    console.error('Copy teams to season error:', error);
    res.status(500).json({ error: 'Failed to copy teams to season' });
  }
};

export const getSeasonsByLeague = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { leagueId } = req.params;

    const league = await prisma.league.findUnique({ where: { id: leagueId } });
    if (!league) {
      res.status(404).json({ error: 'League not found' });
      return;
    }

    // The league was checked on the way in; its page lists what it has published.
    const seasons = await prisma.season.findMany({
      where: { AND: [{ leagueId: leagueId }, listedSeasonInLeagueWhere(req.user)] },
      include: {
        league: { select: { id: true, name: true, path: true, sportType: true, logo: true, managerId: true, visibility: true } },
        _count: { select: { seasonTeams: true, games: true } }
      },
      orderBy: { startDate: 'desc' }
    });

    res.json(seasons);
  } catch (error) {
    console.error('Get seasons by league error:', error);
    res.status(500).json({ error: 'Failed to fetch seasons' });
  }
};
