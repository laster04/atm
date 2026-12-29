import { Request, Response } from 'express';
import prisma from '../config/database.js';
import { toNullableId } from '../utils/ids.js';
import { isAdmin } from '../services/access.js';
import { publicManagerSelect } from '../services/publicView.js';
import { isVisibility, listedLeagueWhere, listedSeasonInLeagueWhere } from '../services/visibility.js';
import {
  AuthRequest,
  CreateLeagueRequest,
  UpdateLeagueRequest,
} from '../types/index.js';
import { Prisma } from '@prisma/client';
import { prepareLogo, settleLogo } from '../services/storage/logoField.js';
import { releaseFiles } from '../services/storage/files.js';

export const getAllLeagues = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const leagues = await prisma.league.findMany({
      where: listedLeagueWhere(req.user),
      include: {
        // A count of hidden seasons would still say a hidden season exists.
        _count: { select: { seasons: { where: listedSeasonInLeagueWhere(req.user) } } },
        manager: { select: publicManagerSelect }
      },
      orderBy: { name: 'asc' }
    });
    res.json(leagues);
  } catch (error) {
    console.error('Get leagues error:', error);
    res.status(500).json({ error: 'Failed to fetch leagues' });
  }
};

export const getMyLeagues = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const leagues = await prisma.league.findMany({
      where: { managerId: req.user!.id },
      include: {
        _count: { select: { seasons: true } },
        manager: { select: { id: true, name: true, email: true } }
      },
      orderBy: { name: 'asc' }
    });
    res.json(leagues);
  } catch (error) {
    console.error('Get my leagues error:', error);
    res.status(500).json({ error: 'Failed to fetch leagues' });
  }
};

export const getLeagueById = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const league = await prisma.league.findUnique({
      where: { id: id },
      include: {
        seasons: {
          where: listedSeasonInLeagueWhere(req.user),
          include: {
            _count: { select: { seasonTeams: true, games: true } }
          },
          orderBy: { startDate: 'desc' }
        },
        manager: { select: publicManagerSelect }
      }
    });

    if (!league) {
      res.status(404).json({ error: 'League not found' });
      return;
    }

    res.json(league);
  } catch (error) {
    console.error('Get league error:', error);
    res.status(500).json({ error: 'Failed to fetch league' });
  }
};

export const createLeague = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, sportType, logo, description, visibility } = req.body as CreateLeagueRequest;

    if (!name || !sportType) {
      res.status(400).json({ error: 'Name and sport type are required' });
      return;
    }
    if (visibility !== undefined && !isVisibility(visibility)) {
      res.status(400).json({ error: 'Invalid visibility' });
      return;
    }

    // The creator owns the league; only an admin may hand it to someone else.
    // TODO(free-tier): cap how many leagues a non-admin may own once quotas land.
    const managerId = isAdmin(req.user!) ? (toNullableId(req.body.managerId) ?? null) : req.user!.id;
    const storedLogo = await prepareLogo(logo, null, req.user!.id);

    const league = await prisma.league.create({
      data: {
        name,
        sportType,
        logo: storedLogo,
        description,
        managerId,
        ...(visibility && { visibility })
      },
      include: {
        manager: { select: { id: true, name: true, email: true } }
      }
    });
    await settleLogo({ type: 'LEAGUE', id: league.id }, storedLogo);

    res.status(201).json(league);
  } catch (error) {
    console.error('Create league error:', error);
    res.status(500).json({ error: 'Failed to create league' });
  }
};

export const updateLeague = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, sportType, logo, description, visibility } = req.body as UpdateLeagueRequest;

    if (visibility !== undefined && !isVisibility(visibility)) {
      res.status(400).json({ error: 'Invalid visibility' });
      return;
    }

    const current = await prisma.league.findUnique({ where: { id: id }, select: { logo: true } });
    if (!current) {
      res.status(404).json({ error: 'League not found' });
      return;
    }
    const storedLogo = await prepareLogo(logo, current.logo, req.user!.id);

    const league = await prisma.league.update({
      where: { id: id },
      data: {
        ...(name && { name }),
        ...(sportType && { sportType }),
        ...(storedLogo !== undefined && { logo: storedLogo }),
        ...(description !== undefined && { description }),
        ...(visibility && { visibility })
      },
      include: {
        manager: { select: { id: true, name: true, email: true } }
      }
    });
    await settleLogo({ type: 'LEAGUE', id: league.id }, storedLogo);

    res.json(league);
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'League not found' });
      return;
    }
    console.error('Update league error:', error);
    res.status(500).json({ error: 'Failed to update league' });
  }
};

export const deleteLeague = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const league = await prisma.league.findUnique({
      where: { id: id },
      include: { _count: { select: { seasons: true } } }
    });
    if (!league) {
      res.status(404).json({ error: 'League not found' });
      return;
    }

    // No one can delete a league that still has seasons, regardless of role
    if (league._count.seasons > 0) {
      res.status(403).json({ error: 'Cannot delete a league with existing seasons' });
      return;
    }

    await prisma.league.delete({ where: { id: id } });
    await releaseFiles([{ type: 'LEAGUE', id }]);
    res.json({ message: 'League deleted successfully' });
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
      res.status(404).json({ error: 'League not found' });
      return;
    }
    console.error('Delete league error:', error);
    res.status(500).json({ error: 'Failed to delete league' });
  }
};

