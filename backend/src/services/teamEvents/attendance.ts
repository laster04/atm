import crypto from 'crypto';
import { AttendanceStatus, PlayerPaymentType, Prisma } from '@prisma/client';
import prisma from '../../config/database.js';
import { zonedDateTime, zonedParts } from '../../utils/time.js';

/**
 * Who is coming, who has paid for the match, and the link a player without an
 * account answers through.
 *
 * Whether a player owes for a match is settled on their answer, not looked up
 * from how they pay today: the row carries `perMatch`, copied from the player
 * when it is written. Changing how someone pays touches today's matches and
 * later ones only, so it neither forgives nor invents an old debt.
 */

/** An answer without its payment columns: what everyone but the team's manager gets. */
export const attendanceSelect = {
  id: true,
  eventId: true,
  playerId: true,
  status: true,
  note: true,
  respondedById: true,
  respondedAt: true,
  player: { select: { id: true, name: true, number: true, userId: true } },
} satisfies Prisma.AttendanceSelect;

/** Midnight today where the matches are played, not where the server runs. */
export const startOfToday = (now = new Date()): Date => {
  const { year, month, day } = zonedParts(now);
  return zonedDateTime(year, month, day);
};

interface Answer {
  eventId: string;
  playerId: string;
  status: AttendanceStatus;
  /** Left out: an earlier note stays as it is. */
  note?: string | null;
  /** Null when the player answered through their link. */
  respondedById: string | null;
}

export const saveAnswer = async ({ eventId, playerId, status, note, respondedById }: Answer) => {
  const answer = {
    status,
    respondedById,
    respondedAt: new Date(),
    ...(note !== undefined && { note: note?.trim() || null }),
  };
  const own = await prisma.playerPrivate.findUnique({ where: { playerId }, select: { paymentType: true } });
  return prisma.attendance.upsert({
    where: { eventId_playerId: { eventId, playerId } },
    create: { eventId, playerId, perMatch: own?.paymentType === 'PER_MATCH', ...answer },
    update: answer,
    select: attendanceSelect,
  });
};

/**
 * Sets how a player pays. A match already paid for stays paid even if the
 * player pays long-term from now on.
 */
export const setPaymentType = async (
  playerId: string,
  paymentType: PlayerPaymentType | null
): Promise<void> => {
  await prisma.$transaction([
    prisma.playerPrivate.upsert({
      where: { playerId },
      create: { playerId, paymentType },
      update: { paymentType },
    }),
    prisma.attendance.updateMany({
      where: { playerId, paidAt: null, event: { startsAt: { gte: startOfToday() } } },
      data: { perMatch: paymentType === 'PER_MATCH' },
    }),
  ]);
};

export const newLinkToken = (): string => crypto.randomBytes(24).toString('base64url');

export const attendanceLinkUrl = (token: string): string =>
  `${process.env.APP_URL || 'http://localhost:5173'}/dochazka/${token}`;

/**
 * Gives every player of the team a link, keeping the ones already sent out.
 *
 * Two managers may open the list at the same moment, so each step only fills in
 * what is still missing: neither can cancel a link the other was just given.
 */
export const ensureTeamLinks = async (teamId: string) => {
  const without = await prisma.player.findMany({
    where: { teamId, OR: [{ private: null }, { private: { linkToken: null } }] },
    select: { id: true },
  });
  if (without.length > 0) {
    await prisma.playerPrivate.createMany({
      data: without.map(player => ({ playerId: player.id })),
      skipDuplicates: true,
    });
    await Promise.all(
      without.map(player =>
        prisma.playerPrivate.updateMany({
          where: { playerId: player.id, linkToken: null },
          data: { linkToken: newLinkToken() },
        })
      )
    );
  }

  const links = await prisma.playerPrivate.findMany({
    where: { player: { teamId }, linkToken: { not: null } },
    select: { playerId: true, linkToken: true, linkLastUsedAt: true },
  });
  return links.map(({ playerId, linkToken, linkLastUsedAt }) => ({
    playerId,
    url: attendanceLinkUrl(linkToken!),
    lastUsedAt: linkLastUsedAt,
  }));
};

/** Replaces a player's link; the old one stops working at once. */
export const replaceLink = async (playerId: string) => {
  const linkToken = newLinkToken();
  await prisma.playerPrivate.upsert({
    where: { playerId },
    create: { playerId, linkToken },
    update: { linkToken, linkLastUsedAt: null },
  });
  return { playerId, url: attendanceLinkUrl(linkToken), lastUsedAt: null };
};

export const findPlayerByLink = async (token: string) => {
  const own = await prisma.playerPrivate.findUnique({
    where: { linkToken: token },
    select: {
      player: {
        select: {
          id: true,
          name: true,
          number: true,
          teamId: true,
          team: { select: { id: true, name: true, logo: true, primaryColor: true } },
        },
      },
    },
  });
  return own?.player ?? null;
};
