import { Request, Response } from 'express';
import { CardColor, MatchEventType, Prisma, SportType } from '@prisma/client';
import prisma from '../config/database.js';
import { AuthRequest, PathParams } from '../types/index.js';
import { recomputeGameFromEvents } from '../services/matchEvents/derive.js';
import { recordAudit } from '../services/audit/record.js';
import { profileFor } from '../services/sports/profile.js';

const EVENT_TYPES = Object.values(MatchEventType);

export interface EventBody {
  type?: string;
  period?: number;
  minute?: number | null;
  second?: number | null;
  teamId?: string;
  playerId?: string | null;
  assistPlayerId?: string | null;
  secondaryAssistPlayerId?: string | null;
  penaltyMinutes?: number | null;
  penaltyType?: string | null;
  cardColor?: string | null;
  note?: string | null;
}

type ValidationError = { status: number; error: string };

const isInt = (value: unknown): value is number => Number.isInteger(value);

/**
 * Checks an event against the game it belongs to. Everything here is a rule
 * about the match itself rather than about permissions: which teams are playing,
 * whose players may appear, and which fields the event type allows.
 */
export const validate = async (
  body: EventBody,
  game: { id: string; homeTeamId: string; awayTeamId: string; season: { league: { sportType: SportType } } }
): Promise<ValidationError | null> => {
  // Each sport's report has its own events: cards in football, penalties in
  // hockey. Basketball and volleyball have no event log yet.
  const allowed = profileFor(game.season.league.sportType).events;
  if (allowed.length === 0) {
    return { status: 409, error: 'This sport has no match report. Enter the result and player statistics directly.' };
  }
  if (!body.type || !EVENT_TYPES.includes(body.type as MatchEventType)) {
    return { status: 400, error: `type must be one of ${allowed.join(', ')}` };
  }
  if (!allowed.includes(body.type as MatchEventType)) {
    return { status: 400, error: `${body.type} is not part of this sport's match report` };
  }
  if (!body.teamId) return { status: 400, error: 'teamId is required' };
  if (body.teamId !== game.homeTeamId && body.teamId !== game.awayTeamId) {
    return { status: 400, error: 'teamId must be one of the teams playing this game' };
  }
  if (body.period !== undefined && (!isInt(body.period) || body.period < 1)) {
    return { status: 400, error: 'period must be a whole number of 1 or more' };
  }
  for (const field of ['minute', 'second'] as const) {
    const value = body[field];
    if (value !== undefined && value !== null && (!isInt(value) || value < 0)) {
      return { status: 400, error: `${field} must be zero or more` };
    }
  }

  const credited = [body.playerId, body.assistPlayerId, body.secondaryAssistPlayerId].filter(
    (id): id is string => typeof id === 'string' && id.length > 0
  );

  // A player cannot assist their own goal, or assist it twice.
  if (new Set(credited).size !== credited.length) {
    return { status: 400, error: 'A player may appear only once on the same event' };
  }

  if (credited.length > 0) {
    const players = await prisma.player.findMany({
      where: { id: { in: credited } },
      select: { id: true, teamId: true },
    });
    if (players.length !== credited.length) {
      return { status: 404, error: 'Player not found' };
    }
    // Credit always goes to a player on the team the event belongs to. An own
    // goal is recorded against the team that benefits, with no scorer named.
    if (players.some(player => player.teamId !== body.teamId)) {
      return { status: 400, error: 'Players credited on an event must belong to that team' };
    }
  }

  if (body.type === 'GOAL') {
    if (body.penaltyMinutes != null) {
      return { status: 400, error: 'penaltyMinutes belongs on a PENALTY event' };
    }
  } else if (body.type === 'PENALTY') {
    if (body.assistPlayerId || body.secondaryAssistPlayerId) {
      return { status: 400, error: 'Assists belong on a GOAL event' };
    }
    if (body.penaltyMinutes != null && (!isInt(body.penaltyMinutes) || body.penaltyMinutes < 0)) {
      return { status: 400, error: 'penaltyMinutes must be zero or more' };
    }
  } else if (body.assistPlayerId || body.secondaryAssistPlayerId || body.penaltyMinutes != null) {
    return { status: 400, error: `${body.type} events carry no assists or penalty minutes` };
  }

  if (body.type === 'CARD') {
    if (!body.cardColor || !Object.values(CardColor).includes(body.cardColor as CardColor)) {
      return { status: 400, error: 'A CARD event needs cardColor YELLOW or RED' };
    }
  } else if (body.cardColor) {
    return { status: 400, error: 'cardColor belongs on a CARD event' };
  }

  return null;
};

export const toData = (body: EventBody) => ({
  type: body.type as MatchEventType,
  period: body.period ?? 1,
  minute: body.minute ?? null,
  second: body.second ?? null,
  playerId: body.playerId || null,
  assistPlayerId: body.assistPlayerId || null,
  secondaryAssistPlayerId: body.secondaryAssistPlayerId || null,
  penaltyMinutes: body.penaltyMinutes ?? null,
  penaltyType: body.penaltyType || null,
  cardColor: (body.cardColor as CardColor | null | undefined) || null,
  note: body.note || null,
});

/** The shape a report change takes in the audit trail. */
export const auditView = (event: {
  id: string;
  type: MatchEventType;
  period: number;
  minute: number | null;
  teamId: string;
  playerId: string | null;
  assistPlayerId: string | null;
  secondaryAssistPlayerId: string | null;
  penaltyMinutes: number | null;
}) => ({
  eventId: event.id,
  type: event.type,
  period: event.period,
  minute: event.minute,
  teamId: event.teamId,
  playerId: event.playerId,
  assistPlayerId: event.assistPlayerId,
  secondaryAssistPlayerId: event.secondaryAssistPlayerId,
  penaltyMinutes: event.penaltyMinutes,
});

export const eventInclude = {
  team: { select: { id: true, name: true, logo: true, primaryColor: true } },
  player: { select: { id: true, name: true, number: true } },
  assistPlayer: { select: { id: true, name: true, number: true } },
  secondaryAssistPlayer: { select: { id: true, name: true, number: true } },
} satisfies Prisma.MatchEventInclude;

export const orderedByClock: Prisma.MatchEventOrderByWithRelationInput[] = [
  { period: 'asc' },
  { minute: 'asc' },
  { second: 'asc' },
  { createdAt: 'asc' },
];

export const getEventsByGameId = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    const { gameId } = req.params;
    const events = await prisma.matchEvent.findMany({
      where: { gameId },
      include: eventInclude,
      orderBy: orderedByClock,
    });
    res.json(events);
  } catch (error) {
    console.error('Get match events error:', error);
    res.status(500).json({ error: 'Failed to fetch match events' });
  }
};

export const createEvent = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { gameId } = req.params;
    const body = req.body as EventBody;

    const game = await prisma.game.findUnique({
      where: { id: gameId },
      select: {
        id: true, homeTeamId: true, awayTeamId: true,
        eventsAuthoritative: true, confirmedAt: true,
        season: { select: { league: { select: { sportType: true } } } },
      },
    });
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    if (game.confirmedAt) {
      res.status(409).json({ error: 'This game is confirmed. Reopen it before changing the report.' });
      return;
    }

    const invalid = await validate(body, game);
    if (invalid) {
      res.status(invalid.status).json({ error: invalid.error });
      return;
    }

    // Recording the first event hands the game's figures over to the event log,
    // which would silently overwrite anything entered by hand. Refuse instead,
    // so whoever entered those totals decides to give them up.
    if (!game.eventsAuthoritative) {
      const existingStats = await prisma.playerGameStatistic.count({ where: { gameId } });
      if (existingStats > 0) {
        res.status(409).json({
          error:
            'This game already has statistics entered by hand. Remove them before recording events, which then become the source of its score and statistics.',
        });
        return;
      }
    }

    const event = await prisma.$transaction(async tx => {
      const created = await tx.matchEvent.create({
        data: {
          ...toData(body),
          gameId,
          teamId: body.teamId!,
          recordedById: req.user?.id ?? null,
        },
        include: eventInclude,
      });
      await recomputeGameFromEvents(tx, gameId);
      await recordAudit(
        {
          entityType: 'Game',
          entityId: gameId,
          action: 'CREATE',
          after: auditView(created),
          actorId: req.user?.id ?? null,
        },
        tx
      );
      return created;
    });

    res.status(201).json(event);
  } catch (error) {
    console.error('Create match event error:', error);
    res.status(500).json({ error: 'Failed to create match event' });
  }
};

export const updateEvent = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const body = req.body as EventBody;

    const existing = await prisma.matchEvent.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Match event not found' });
      return;
    }

    const game = await prisma.game.findUnique({
      where: { id: existing.gameId },
      select: {
        id: true, homeTeamId: true, awayTeamId: true, confirmedAt: true,
        season: { select: { league: { select: { sportType: true } } } },
      },
    });
    if (!game) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }

    if (game.confirmedAt) {
      res.status(409).json({ error: 'This game is confirmed. Reopen it before changing the report.' });
      return;
    }

    // An update is validated as the whole event it will become, so a partial
    // body cannot leave behind a combination the create path would reject.
    const merged: EventBody = {
      ...body,
      type: body.type ?? existing.type,
      teamId: body.teamId ?? existing.teamId,
    };
    // A card keeps its colour unless the edit changes it.
    if (merged.type === 'CARD' && merged.cardColor === undefined) merged.cardColor = existing.cardColor;
    const invalid = await validate(merged, game);
    if (invalid) {
      res.status(invalid.status).json({ error: invalid.error });
      return;
    }

    const event = await prisma.$transaction(async tx => {
      const updated = await tx.matchEvent.update({
        where: { id },
        data: { ...toData(merged), teamId: merged.teamId! },
        include: eventInclude,
      });
      await recomputeGameFromEvents(tx, existing.gameId);
      await recordAudit(
        {
          entityType: 'Game',
          entityId: existing.gameId,
          action: 'UPDATE',
          before: auditView(existing),
          after: auditView(updated),
          actorId: req.user?.id ?? null,
        },
        tx
      );
      return updated;
    });

    res.json(event);
  } catch (error) {
    console.error('Update match event error:', error);
    res.status(500).json({ error: 'Failed to update match event' });
  }
};

export const deleteEvent = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const existing = await prisma.matchEvent.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Match event not found' });
      return;
    }

    const game = await prisma.game.findUnique({
      where: { id: existing.gameId },
      select: { confirmedAt: true },
    });
    if (game?.confirmedAt) {
      res.status(409).json({ error: 'This game is confirmed. Reopen it before changing the report.' });
      return;
    }

    await prisma.$transaction(async tx => {
      await tx.matchEvent.delete({ where: { id } });
      await recomputeGameFromEvents(tx, existing.gameId);
      await recordAudit(
        {
          entityType: 'Game',
          entityId: existing.gameId,
          action: 'DELETE',
          before: auditView(existing),
          actorId: req.user?.id ?? null,
        },
        tx
      );
    });

    res.json({ message: 'Match event deleted' });
  } catch (error) {
    console.error('Delete match event error:', error);
    res.status(500).json({ error: 'Failed to delete match event' });
  }
};
