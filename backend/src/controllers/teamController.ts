import { Request, Response } from 'express';
import prisma from '../config/database.js';
import { addableTeamWhere, canAddTeams, canAdministerTeam, mayNameManager, TEAM_NOT_YOURS } from '../services/access.js';
import { canSeeFullRoster, publicManagerSelect, toPublicManager, toPublicPlayer } from '../services/publicView.js';
import { listedSeasonWhere, listedTeamWhere, teamSeasonWhere } from '../services/visibility.js';
import { teamSports } from '../services/teamSports.js';
import {
  AuthRequest,
  CreateTeamRequest,
  UpdateTeamRequest,
  PathParams,
} from '../types/index.js';
import { toNullableId } from '../utils/ids.js';
import { Prisma } from '@prisma/client';
import { prepareLogo, settleLogo } from '../services/storage/logoField.js';
import { releaseFiles } from '../services/storage/files.js';
import { recordAudit } from '../services/audit/record.js';
import { assertSeasonTeamSlot, SeasonTeamLimitError, seasonTeamLimitBody } from '../services/plans/leaguePlan.js';

export const getMyTeams = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const now = new Date();
    const teams = await prisma.team.findMany({
      where: { managerId: req.user!.id },
      include: {
        seasonTeams: {
          include: {
            season: {
              include: {
                league: { select: { id: true, name: true, path: true, sportType: true } }
              }
            }
          }
        },
        _count: { select: { players: true } },
        manager: { select: { id: true, name: true, email: true } },
        // Only the next fixture still ahead on each side; the list screen shows one.
        homeGames: {
          where: { status: 'SCHEDULED', date: { gte: now } },
          include: { awayTeam: { select: { id: true, name: true, path: true } } },
          orderBy: { date: 'asc' },
          take: 1
        },
        awayGames: {
          where: { status: 'SCHEDULED', date: { gte: now } },
          include: { homeTeam: { select: { id: true, name: true, path: true } } },
          orderBy: { date: 'asc' },
          take: 1
        }
      },
      orderBy: { name: 'asc' }
    });

    // Map to include a convenience `season` field (most recent active or first season)
    const teamsWithSeason = teams.map(team => {
      const activeSeason = team.seasonTeams
        .map(st => st.season)
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())
        .find(s => s.status === 'ACTIVE') || team.seasonTeams[0]?.season || null;

      const nextGame = [...team.homeGames, ...team.awayGames]
        .sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime())[0] ?? null;

      return { ...team, season: activeSeason, nextGame };
    });

    res.json(teamsWithSeason);
  } catch (error) {
    console.error('Get my teams error:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
};

export const getTeamsBySeasonId = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { seasonId } = req.params;
    const teams = await prisma.team.findMany({
      where: { seasonTeams: { some: { seasonId: seasonId } } },
      include: {
        _count: { select: { players: true } },
        manager: { select: publicManagerSelect }
      },
      orderBy: { name: 'asc' }
    });
    res.json(teams);
  } catch (error) {
    console.error('Get teams error:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
};

// A game with what its public address is made of.
const linkedGame = {
  homeTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } },
  awayTeam: { select: { id: true, name: true, logo: true, primaryColor: true, path: true } },
  season: { select: { id: true, name: true, path: true } },
} as const;

export const getTeamById = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    // A team is never hidden, but what it did in a hidden season is: its page
    // shows the seasons and fixtures that are listed, and to its own manager
    // also the unlisted ones.
    const shownSeason = await teamSeasonWhere(req.user, id);
    const team = await prisma.team.findUnique({
      where: { id: id },
      include: {
        seasonTeams: {
          where: { season: shownSeason },
          include: {
            season: {
              include: {
                league: { select: { id: true, name: true, path: true, sportType: true } }
              }
            }
          }
        },
        players: { orderBy: { number: 'asc' } },
        manager: { select: { id: true, name: true, email: true } },
        homeGames: {
          where: { season: shownSeason },
          include: linkedGame,
          orderBy: { date: 'asc' }
        },
        awayGames: {
          where: { season: shownSeason },
          include: linkedGame,
          orderBy: { date: 'asc' }
        }
      }
    });

    if (!team) {
      res.status(404).json({ error: 'Team not found' });
      return;
    }

    // Undated games must sort last: `new Date(null)` is the epoch, which would
    // push every unscheduled game ahead of real fixtures (and, because the two
    // relations are concatenated, make the first N games all home games).
    const allGames = [...team.homeGames, ...team.awayGames].sort((a, b) => {
      if (!a.date && !b.date) return a.createdAt.getTime() - b.createdAt.getTime();
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });

    // Add convenience `season` field (most recent active or first)
    const activeSeason = team.seasonTeams
      .map(st => st.season)
      .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())
      .find(s => s.status === 'ACTIVE') || team.seasonTeams[0]?.season || null;

    // A visitor gets the roster a spectator needs and no contact details; the
    // team's own people get what they entered.
    const sportTypes = await teamSports(team.id);

    if (!(await canSeeFullRoster(req.user, team.id))) {
      res.json({
        ...team,
        players: team.players.map(toPublicPlayer),
        manager: toPublicManager(team.manager),
        games: allGames,
        season: activeSeason,
        sportTypes,
      });
      return;
    }

    // The chat link joins the group, so only the team's own people see it here;
    // players on the roster get it from /players/me.
    const { chatUrl } = await prisma.team.findUniqueOrThrow({ where: { id: team.id }, select: { chatUrl: true } });

    res.json({ ...team, chatUrl, games: allGames, season: activeSeason, sportTypes });
  } catch (error) {
    console.error('Get team error:', error);
    res.status(500).json({ error: 'Failed to fetch team' });
  }
};

export const createTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { seasonId } = req.params;
    const { name, logo } = req.body as CreateTeamRequest;
    const managerId = toNullableId(req.body.managerId);

    if (!name) {
      res.status(400).json({ error: 'Team name is required' });
      return;
    }
    if (managerId !== undefined && !mayNameManager(req.user!, managerId)) {
      res.status(403).json({ error: 'Invite the manager instead of naming them' });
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

    const storedLogo = await prepareLogo(logo, null, req.user!.id);

    // Create team and SeasonTeam association in a transaction
    const team = await prisma.$transaction(async (tx) => {
      await assertSeasonTeamSlot(tx, seasonId);
      const newTeam = await tx.team.create({
        data: {
          name,
          logo: storedLogo,
          managerId: managerId ?? null
        },
        include: {
          manager: { select: { id: true, name: true, email: true } }
        }
      });

      await tx.seasonTeam.create({
        data: {
          seasonId: seasonId,
          teamId: newTeam.id
        }
      });

      return newTeam;
    });
    await settleLogo({ type: 'TEAM', id: team.id }, storedLogo);

    res.status(201).json(team);
  } catch (error) {
    if (error instanceof SeasonTeamLimitError) {
      res.status(409).json(seasonTeamLimitBody(error));
      return;
    }
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
      res.status(400).json({ error: 'Team name already exists in this season' });
      return;
    }
    console.error('Create team error:', error);
    res.status(500).json({ error: 'Failed to create team' });
  }
};

const CHAT_URL_MAX = 500;

/**
 * A chat link as stored: undefined leaves it alone, null clears it. Only https
 * is taken - the link is a button players tap, so anything else (javascript:,
 * a bare word) is refused rather than rendered.
 */
const parseChatUrl = (value: unknown): string | null | undefined | false => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (trimmed.length > CHAT_URL_MAX) return false;
  try {
    return new URL(trimmed).protocol === 'https:' ? trimmed : false;
  } catch {
    return false;
  }
};

export const updateTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, logo, primaryColor } = req.body as UpdateTeamRequest;
    const managerId = toNullableId(req.body.managerId);
    const chatUrl = parseChatUrl(req.body.chatUrl);
    if (chatUrl === false) {
      res.status(400).json({ error: 'Chat link must be an https:// address' });
      return;
    }

    const existingTeam = await prisma.team.findUnique({
      where: { id: id },
      include: {
        seasonTeams: {
          include: {
            season: { include: { league: { select: { managerId: true } } } }
          }
        }
      }
    });

    if (!existingTeam) {
      res.status(404).json({ error: 'Team not found' });
      return;
    }


    // requireTeamAccess lets the team's own manager edit the team, but handing the
    // team to a different manager is reserved for the league side, and goes
    // through an invitation the new manager accepts.
    if (managerId !== undefined && managerId !== existingTeam.managerId
        && !(mayNameManager(req.user!, managerId) && await canAdministerTeam(req.user!, id))) {
      res.status(403).json({ error: 'Not authorized to change the manager of this team' });
      return;
    }

    const storedLogo = await prepareLogo(logo, existingTeam.logo, req.user!.id);

    const team = await prisma.team.update({
      where: { id: id },
      data: {
        ...(name && { name }),
        ...(storedLogo !== undefined && { logo: storedLogo }),
        ...(primaryColor !== undefined && { primaryColor }),
        ...(chatUrl !== undefined && { chatUrl }),
        ...(managerId !== undefined && { managerId }),
      },
      // Only someone who may edit the team gets here, so they get the link back.
      omit: { chatUrl: false },
      include: {
        manager: { select: { id: true, name: true, email: true } }
      }
    });
    await settleLogo({ type: 'TEAM', id: team.id }, storedLogo);

    res.json(team);
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'Team not found' });
      return;
    }
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
      res.status(400).json({ error: 'Team name already exists' });
      return;
    }
    console.error('Update team error:', error);
    res.status(500).json({ error: 'Failed to update team' });
  }
};

export const deleteTeam = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const team = await prisma.team.findUnique({
      where: { id: id },
      include: {
        seasonTeams: {
          include: {
            season: { include: { league: { select: { managerId: true } } } }
          }
        }
      }
    });

    if (!team) {
      res.status(404).json({ error: 'Team not found' });
      return;
    }

    // Games hold other teams' results too: deleting them with the team would
    // silently change everyone's table. The database refuses it anyway, so
    // say why instead of failing.
    const games = await prisma.game.count({ where: { OR: [{ homeTeamId: id }, { awayTeamId: id }] } });
    if (games > 0) {
      res.status(409).json({
        error: 'This team has games. Delete its games first, or remove the team from the season.',
        code: 'TEAM_HAS_GAMES',
        games,
      });
      return;
    }

    await prisma.team.delete({ where: { id: id } });
    await releaseFiles([{ type: 'TEAM', id }]);
    await recordAudit({
      entityType: 'Team',
      entityId: id,
      action: 'DELETE',
      before: { name: team.name, seasonIds: team.seasonTeams.map(entry => entry.seasonId) },
      actorId: req.user?.id ?? null,
    });
    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    console.error('Delete team error:', error);
    res.status(500).json({ error: 'Failed to delete team' });
  }
};

export const addTeamToSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, seasonId } = req.params;

    const team = await prisma.team.findUnique({ where: { id: id } });
    if (!team) {
      res.status(404).json({ error: 'Team not found' });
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

    if (!(await canAddTeams(req.user!, [id]))) {
      res.status(403).json(TEAM_NOT_YOURS);
      return;
    }

    await prisma.$transaction(async (tx) => {
      await assertSeasonTeamSlot(tx, seasonId);
      await tx.seasonTeam.create({ data: { seasonId, teamId: id } });
    });

    res.status(201).json({ message: 'Team added to season successfully' });
  } catch (error) {
    if (error instanceof SeasonTeamLimitError) {
      res.status(409).json(seasonTeamLimitBody(error));
      return;
    }
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
      res.status(400).json({ error: 'Team is already in this season' });
      return;
    }
    console.error('Add team to season error:', error);
    res.status(500).json({ error: 'Failed to add team to season' });
  }
};

export const removeTeamFromSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, seasonId } = req.params;

    const seasonTeam = await prisma.seasonTeam.findUnique({
      where: {
        seasonId_teamId: {
          seasonId: seasonId,
          teamId: id
        }
      },
      include: {
        season: { include: { league: { select: { managerId: true } } } }
      }
    });

    if (!seasonTeam) {
      res.status(404).json({ error: 'Team is not in this season' });
      return;
    }

    if (seasonTeam.season.archivedAt) {
      res.status(400).json({ error: 'Cannot modify an archived season' });
      return;
    }

    // Delete related games for this team in this season
    await prisma.$transaction(async (tx) => {
      await tx.game.deleteMany({
        where: {
          seasonId: seasonId,
          OR: [
            { homeTeamId: id },
            { awayTeamId: id }
          ]
        }
      });

      await tx.seasonTeam.delete({
        where: {
          seasonId_teamId: {
            seasonId: seasonId,
            teamId: id
          }
        }
      });
    });

    res.json({ message: 'Team removed from season successfully' });
  } catch (error) {
    console.error('Remove team from season error:', error);
    res.status(500).json({ error: 'Failed to remove team from season' });
  }
};

export const getTeamsAvailableForSeason = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { seasonId } = req.params;

    const season = await prisma.season.findUnique({ where: { id: seasonId } });
    if (!season) {
      res.status(404).json({ error: 'Season not found' });
      return;
    }

    // Teams this user may add that are NOT already in this season
    const teams = await prisma.team.findMany({
      where: {
        AND: [{ seasonTeams: { none: { seasonId: seasonId } } }, addableTeamWhere(req.user!)]
      },
      include: {
        _count: { select: { players: true } },
        manager: { select: publicManagerSelect }
      },
      orderBy: { name: 'asc' }
    });

    res.json(teams);
  } catch (error) {
    console.error('Get available teams error:', error);
    res.status(500).json({ error: 'Failed to fetch available teams' });
  }
};

/**
 * The public directory of teams: every team in the app, newest season first,
 * narrowed by a free-text name, a league, a season or a sport.
 *
 * A team belongs to seasons rather than to one league, so `season` here is the
 * team's most recent one — the same convenience field `getMyTeams` builds, and
 * what the card in the directory reads.
 */
export const getPublicTeams = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { search, leagueId, seasonId, sport } = req.query as Record<string, string | undefined>;
    const take = Math.min(parseInt(req.query.take as string) || 48, 200);
    const skip = parseInt(req.query.skip as string) || 0;

    const listedSeason = listedSeasonWhere(req.user);
    const seasonFilter: Prisma.SeasonWhereInput = {
      ...(seasonId && { id: seasonId }),
      ...(leagueId && { leagueId }),
      ...(sport && { league: { sportType: sport as any } }),
    };
    const where: Prisma.TeamWhereInput = {
      AND: [
        listedTeamWhere(req.user),
        {
          ...(search && { name: { contains: search, mode: 'insensitive' } }),
          // Narrowing by a hidden season finds nothing rather than its teams.
          ...(Object.keys(seasonFilter).length > 0 && {
            seasonTeams: { some: { season: { AND: [seasonFilter, listedSeason] } } }
          }),
        },
      ],
    };

    const [teams, total] = await Promise.all([
      prisma.team.findMany({
        where,
        include: {
          _count: { select: { players: true } },
          seasonTeams: {
            where: { season: listedSeason },
            include: {
              season: {
                include: { league: { select: { id: true, name: true, path: true, sportType: true } } }
              }
            }
          }
        },
        orderBy: { name: 'asc' },
        take,
        skip
      }),
      prisma.team.count({ where })
    ]);

    const items = teams.map(team => {
      const seasons = team.seasonTeams
        .map(st => st.season)
        .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
      const { seasonTeams, ...rest } = team;
      return {
        ...rest,
        season: seasons.find(s => s.status === 'ACTIVE') ?? seasons[0] ?? null,
        seasonCount: seasons.length
      };
    });

    res.json({ items, total });
  } catch (error) {
    console.error('Get public teams error:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
};
