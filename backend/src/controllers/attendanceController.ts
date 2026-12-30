import { Request, Response } from 'express';
import { AttendanceStatus, PlayerPaymentType, Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import { AuthRequest, PathParams } from '../types/index.js';
import { canSeeTeamPayments } from '../services/access.js';
import {
  ensureTeamLinks,
  findPlayerByLink,
  replaceLink,
  saveAnswer,
  setPaymentType,
} from '../services/teamEvents/attendance.js';

const PAYMENT_TYPES = Object.values(PlayerPaymentType);
/** What a player can say. "No response" is a state, not an answer. */
const ANSWERS: AttendanceStatus[] = ['ATTENDING', 'MAYBE', 'NOT_ATTENDING'];

/** How far back the overview reaches. */
const OVERVIEW_MONTHS = 12;

const LINK_NOT_FOUND = 'This link does not exist or was replaced by a new one';

/**
 * One event with the whole roster on it. The payment side - who pays per match
 * and who has - is added only for the team's own manager.
 */
const sendEvent = async (
  req: AuthRequest,
  res: Response,
  where: Prisma.TeamEventWhereUniqueInput
): Promise<void> => {
  try {
    const event = await prisma.teamEvent.findUnique({
      where,
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        startsAt: true,
        endsAt: true,
        location: true,
        teamId: true,
        gameId: true,
        team: { select: { id: true, name: true, primaryColor: true } },
        attendances: {
          select: { playerId: true, status: true, note: true, respondedAt: true, perMatch: true, paidAt: true },
        },
      },
    });
    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    const payments = event.type === 'MATCH' && (await canSeeTeamPayments(req.user!, event.teamId));
    const roster = await prisma.player.findMany({
      where: { teamId: event.teamId },
      select: { id: true, name: true, number: true, private: { select: { paymentType: true } } },
      orderBy: [{ number: 'asc' }, { name: 'asc' }],
    });
    const byPlayer = new Map(event.attendances.map(row => [row.playerId, row]));

    const { attendances: _rows, ...rest } = event;
    res.json({
      ...rest,
      payments,
      players: roster.map(player => {
        const row = byPlayer.get(player.id);
        return {
          id: player.id,
          name: player.name,
          number: player.number,
          status: row?.status ?? 'NO_RESPONSE',
          note: row?.note ?? null,
          ...(payments && {
            paymentType: player.private?.paymentType ?? null,
            perMatch: row?.perMatch ?? player.private?.paymentType === 'PER_MATCH',
            paid: row?.paidAt != null,
          }),
        };
      }),
    });
  } catch (error) {
    console.error('Get team event error:', error);
    res.status(500).json({ error: 'Failed to fetch the event' });
  }
};

export const getEvent = (req: AuthRequest, res: Response): Promise<void> =>
  sendEvent(req, res, { id: req.params.id });

/** The team's own event for a league fixture; there is none until the fixture has a date. */
export const getEventByGame = (req: AuthRequest, res: Response): Promise<void> => {
  const { teamId, gameId } = req.params;
  return sendEvent(req, res, { teamId_gameId: { teamId, gameId } });
};

/**
 * Players against matches already played: who came and, for the team's own
 * manager, who has not paid. "Came" is the answer on record, which the manager
 * can still correct after the match.
 */
export const getTeamOverview = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { teamId } = req.params;
    const payments = await canSeeTeamPayments(req.user!, teamId);
    const now = new Date();
    const since = new Date(now);
    since.setUTCMonth(since.getUTCMonth() - OVERVIEW_MONTHS);

    const [matches, roster] = await Promise.all([
      prisma.teamEvent.findMany({
        where: { teamId, type: 'MATCH', startsAt: { gte: since, lte: now } },
        select: {
          id: true,
          title: true,
          startsAt: true,
          gameId: true,
          attendances: {
            where: { status: 'ATTENDING' },
            select: { playerId: true, perMatch: true, paidAt: true },
          },
        },
        orderBy: { startsAt: 'asc' },
      }),
      prisma.player.findMany({
        where: { teamId },
        select: { id: true, name: true, number: true, private: { select: { paymentType: true } } },
        orderBy: [{ number: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const cells = new Map<string, Record<string, 'CAME' | 'PAID' | 'OWES'>>(
      roster.map(player => [player.id, {}])
    );
    for (const match of matches) {
      for (const row of match.attendances) {
        const line = cells.get(row.playerId);
        if (!line) continue;
        line[match.id] = !payments || !row.perMatch ? 'CAME' : row.paidAt ? 'PAID' : 'OWES';
      }
    }

    res.json({
      payments,
      matches: matches.map(({ id, title, startsAt, gameId }) => ({ id, title, startsAt, gameId })),
      players: roster.map(player => ({
        id: player.id,
        name: player.name,
        number: player.number,
        ...(payments && { paymentType: player.private?.paymentType ?? null }),
        matches: cells.get(player.id),
      })),
    });
  } catch (error) {
    console.error('Get attendance overview error:', error);
    res.status(500).json({ error: 'Failed to fetch the attendance overview' });
  }
};

/** Marks one player's match as paid, or takes the mark back. */
export const setPaid = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id, playerId } = req.params;
    const { paid } = req.body as { paid?: unknown };
    if (typeof paid !== 'boolean') {
      res.status(400).json({ error: 'paid must be true or false' });
      return;
    }

    const event = await prisma.teamEvent.findUnique({ where: { id }, select: { teamId: true, type: true } });
    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }
    if (!(await canSeeTeamPayments(req.user!, event.teamId))) {
      res.status(403).json({ error: 'Only the team manager can see and change payments' });
      return;
    }

    // Taking a mark back is always possible; setting one needs a player who is
    // coming to a match and pays for it on their own.
    const { count } = await prisma.attendance.updateMany({
      where: {
        eventId: id,
        playerId,
        event: { type: 'MATCH' },
        player: { teamId: event.teamId },
        ...(paid && { perMatch: true, status: 'ATTENDING' }),
      },
      data: { paidAt: paid ? new Date() : null },
    });
    if (count === 0) {
      res.status(409).json({ error: 'This player has nothing to pay for this match' });
      return;
    }
    res.json({ playerId, paid });
  } catch (error) {
    console.error('Set payment error:', error);
    res.status(500).json({ error: 'Failed to save the payment' });
  }
};

export const setPlayerPaymentType = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { playerId } = req.params;
    const { paymentType } = req.body as { paymentType?: unknown };
    if (paymentType !== null && !PAYMENT_TYPES.includes(paymentType as PlayerPaymentType)) {
      res.status(400).json({ error: `paymentType must be null or one of ${PAYMENT_TYPES.join(', ')}` });
      return;
    }

    const player = await prisma.player.findUnique({ where: { id: playerId }, select: { teamId: true } });
    if (!player) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    if (!(await canSeeTeamPayments(req.user!, player.teamId))) {
      res.status(403).json({ error: 'Only the team manager can see and change payments' });
      return;
    }

    await setPaymentType(playerId, paymentType as PlayerPaymentType | null);
    res.json({ playerId, paymentType });
  } catch (error) {
    console.error('Set payment type error:', error);
    res.status(500).json({ error: 'Failed to save how the player pays' });
  }
};

/** The personal links of the whole roster, made on first use so they can be sent out. */
export const getTeamLinks = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.json(await ensureTeamLinks(req.params.teamId));
  } catch (error) {
    console.error('Get attendance links error:', error);
    res.status(500).json({ error: 'Failed to prepare the links' });
  }
};

export const resetPlayerLink = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.json(await replaceLink(req.params.playerId));
  } catch (error) {
    // An admin passes the access check for a player that does not exist.
    if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2003') {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    console.error('Reset attendance link error:', error);
    res.status(500).json({ error: 'Failed to replace the link' });
  }
};

/**
 * What the player sees behind their link: upcoming events of their team and
 * their own answers. Nothing about team-mates, and nothing about payments.
 */
const linkPage = async (player: NonNullable<Awaited<ReturnType<typeof findPlayerByLink>>>) => {
  const events = await prisma.teamEvent.findMany({
    where: { teamId: player.teamId, startsAt: { gt: new Date() } },
    select: {
      id: true,
      type: true,
      title: true,
      description: true,
      startsAt: true,
      endsAt: true,
      location: true,
      attendances: { where: { playerId: player.id }, select: { status: true } },
    },
    orderBy: { startsAt: 'asc' },
  });
  return {
    player: { name: player.name, number: player.number },
    team: player.team,
    events: events.map(({ attendances, ...event }) => ({
      ...event,
      status: attendances[0]?.status ?? 'NO_RESPONSE',
    })),
  };
};

export const getLinkPage = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    // The address is the credential; no cache on the way may keep the page.
    res.set('Cache-Control', 'no-store');
    const { token } = req.params;
    const player = await findPlayerByLink(token);
    if (!player) {
      res.status(404).json({ error: LINK_NOT_FOUND });
      return;
    }
    await prisma.playerPrivate.updateMany({ where: { linkToken: token }, data: { linkLastUsedAt: new Date() } });
    res.json(await linkPage(player));
  } catch (error) {
    console.error('Get attendance link error:', error);
    res.status(500).json({ error: 'Failed to load the page' });
  }
};

export const answerByLink = async (req: Request<PathParams>, res: Response): Promise<void> => {
  try {
    res.set('Cache-Control', 'no-store');
    const { token, eventId } = req.params;
    const { status } = req.body as { status?: string };
    if (!status || !ANSWERS.includes(status as AttendanceStatus)) {
      res.status(400).json({ error: `status must be one of ${ANSWERS.join(', ')}` });
      return;
    }

    const player = await findPlayerByLink(token);
    if (!player) {
      res.status(404).json({ error: LINK_NOT_FOUND });
      return;
    }
    const event = await prisma.teamEvent.findUnique({
      where: { id: eventId },
      select: { teamId: true, startsAt: true },
    });
    if (!event || event.teamId !== player.teamId) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }
    if (event.startsAt <= new Date()) {
      res.status(409).json({ error: 'This event has already started' });
      return;
    }

    await saveAnswer({
      eventId,
      playerId: player.id,
      status: status as AttendanceStatus,
      respondedById: null,
    });
    res.json(await linkPage(player));
  } catch (error) {
    console.error('Answer by link error:', error);
    res.status(500).json({ error: 'Failed to save the response' });
  }
};
