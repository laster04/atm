import prisma from '../config/database.js';
import { settleOverdueClaims } from '../services/games/resultClaims.js';

const INTERVAL_MS = 10 * 60 * 1000;
// Any constant; it only has to be the same in every instance of the app.
const LOCK_ID = 7_310_022;

/**
 * One pass, in at most one instance of the app at a time. The transaction only
 * holds the advisory lock; the games are settled on other connections.
 */
const runOnce = async (): Promise<void> => {
  try {
    await prisma.$transaction(async (tx) => {
      const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(${LOCK_ID}) AS locked`;
      if (!locked) return;
      const settled = await settleOverdueClaims();
      if (settled > 0) console.log(`Result deadline: ${settled} game(s) confirmed with the only score sent`);
    }, { timeout: 5 * 60 * 1000, maxWait: 10_000 });
  } catch (error) {
    console.error('Result deadline failed:', error);
  }
};

/** Confirms games where one team sent its score and the other let its day pass. */
export function startClaimDeadline(): void {
  setTimeout(() => void runOnce(), 60_000).unref();
  setInterval(() => void runOnce(), INTERVAL_MS).unref();
}
