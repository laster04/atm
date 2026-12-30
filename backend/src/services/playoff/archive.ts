import { Prisma } from '@prisma/client';
import prisma, { type DbClient } from '../../config/database.js';
import { seriesWinner } from './bracket.js';

/** A team as the bracket draws it. */
export interface ArchivedTeam {
  id: string;
  name: string;
  logo: string | null;
  primaryColor: string | null;
}

/**
 * A series as it stood when its season was archived. The games behind it are
 * deleted then, so the score is kept here, and the teams are copied by name in
 * case a team is deleted or renamed later (as the archived table does).
 */
export interface SeriesArchive {
  homeTeam: ArchivedTeam | null;
  awayTeam: ArchivedTeam | null;
  winnerTeam: ArchivedTeam | null;
  homeWins: number;
  awayWins: number;
}

const teamRef = { select: { id: true, name: true, logo: true, primaryColor: true, path: true } } as const;

/** Played and confirmed: the only results a series counts (services/playoff/sync). */
const isDecided = (game: { status: string; confirmedAt: Date | null; homeScore: number | null; awayScore: number | null }) =>
  game.status === 'COMPLETED' && game.confirmedAt !== null && game.homeScore !== null && game.awayScore !== null;

/**
 * Series that would be cut short by archiving: any without a winner. A season
 * is archived once its play-off is over, like its regular season.
 */
export async function unfinishedSeries(seasonId: string, tx: DbClient = prisma): Promise<number> {
  return tx.playoffSeries.count({ where: { seasonId, winnerTeamId: null } });
}

/**
 * Copies every series of the season into its `archive` column. Runs inside the
 * archive transaction, before the games are deleted.
 */
export async function freezePlayoff(tx: DbClient, seasonId: string): Promise<void> {
  const series = await tx.playoffSeries.findMany({
    where: { seasonId },
    include: { homeTeam: teamRef, awayTeam: teamRef, winnerTeam: teamRef, games: true },
  });

  for (const s of series) {
    const decided = s.games.filter(isDecided).map(g => ({
      homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId, homeScore: g.homeScore!, awayScore: g.awayScore!,
    }));
    const score = s.homeTeamId && s.awayTeamId
      ? seriesWinner(decided, { homeTeamId: s.homeTeamId, awayTeamId: s.awayTeamId }, s.bestOf)
      : { homeWins: 0, awayWins: 0 };
    const archive: SeriesArchive = {
      homeTeam: s.homeTeam,
      awayTeam: s.awayTeam,
      winnerTeam: s.winnerTeam,
      homeWins: score.homeWins,
      awayWins: score.awayWins,
    };
    await tx.playoffSeries.update({
      where: { id: s.id },
      data: { archive: archive as unknown as Prisma.InputJsonValue },
    });
  }
}

/** The frozen series, or null for a season that has not been archived. */
export function readArchive(value: Prisma.JsonValue | null): SeriesArchive | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as unknown as SeriesArchive;
}
