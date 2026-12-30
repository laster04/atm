import { profileFor } from '../sports/profile.js';
import prisma from '../../config/database.js';
import { localeOf, type Locale } from '../../i18n/index.js';
import { computeTable } from '../standings/compute.js';
import { policyFromRows } from '../scoring/resolve.js';
import { COUNTS_TOWARD_TABLE } from '../standings/filters.js';
import { seasonPath } from '../addresses/paths.js';

export interface RoundResult {
  homeTeam: string;
  awayTeam: string;
  /** Team colours, for the shareable image; null when a team has none. */
  homeColor: string | null;
  awayColor: string | null;
  homeScore: number | null;
  awayScore: number | null;
  playedOn: Date | null;
  /**
   * False while the result is still open to correction. It is listed either
   * way - it was played - but it has not moved the table below it yet, and the
   * mail says so rather than leaving a reader to wonder.
   */
  confirmed: boolean;
}

export interface SummaryRow {
  rank: number;
  team: string;
  color: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface SummaryScorer {
  name: string;
  team: string;
  goals: number;
  assists: number;
  /** What the sport ranks by: goals + assists in hockey, goals in football, points in basketball. */
  points: number;
  /** "3+2" where the ranking adds two numbers up; null where it is one number. */
  detail: string | null;
}

export interface RoundSummary {
  seasonId: string;
  /** The season's public address, for the link in the e-mail. */
  seasonPath: string;
  seasonName: string;
  leagueName: string;
  /** The round being summarised, or null for an email of hand-picked games. */
  round: number | null;
  results: RoundResult[];
  standings: SummaryRow[];
  topScorers: SummaryScorer[];
}

export interface Recipient {
  id: string;
  name: string;
  email: string;
  /** Each recipient reads the summary in their own language. */
  locale: Locale;
}

const TOP_SCORER_LIMIT = 5;

/**
 * Everything a results email says: what was played, where that leaves the
 * table, and who scored most in the games listed.
 *
 * The table is the season to date rather than the listed games alone - a
 * handful of results in isolation tells a reader nothing about where their team
 * stands. Returns null when none of the games is finished, so nothing is sent
 * about games that have not happened.
 */
const buildSummary = async (
  seasonId: string,
  games: { round: number } | { ids: string[] }
): Promise<RoundSummary | null> => {
  const season = await prisma.season.findUnique({
    where: { id: seasonId },
    select: {
      id: true,
      name: true,
      path: true,
      scoring: true,
      league: { select: { name: true, scoring: true, sportType: true } },
    },
  });
  if (!season) return null;

  const roundGames = await prisma.game.findMany({
    where: {
      seasonId,
      status: 'COMPLETED',
      ...('round' in games ? { round: games.round } : { id: { in: games.ids } }),
    },
    select: {
      id: true,
      date: true,
      homeScore: true,
      awayScore: true,
      confirmedAt: true,
      homeTeam: { select: { name: true, primaryColor: true } },
      awayTeam: { select: { name: true, primaryColor: true } },
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  });
  if (roundGames.length === 0) return null;

  const seasonTeams = await prisma.seasonTeam.findMany({
    where: { seasonId },
    select: { team: { select: { id: true, name: true, primaryColor: true } } },
  });
  // The table counts confirmed results only, exactly as the season's own table
  // does; a summary that disagreed with the site would be worse than none.
  const allCompleted = await prisma.game.findMany({
    where: { seasonId, ...COUNTS_TOWARD_TABLE },
    // The set scores tell a volleyball 3:2 from a 3:1, which earn different points.
    select: { homeTeamId: true, awayTeamId: true, homeScore: true, awayScore: true, periodScores: true },
  });

  const table = computeTable(
    seasonTeams.map(entry => entry.team),
    allCompleted,
    policyFromRows(season, season.league, 'LEAGUE')
  );

  // The scorers, unlike the table, are the best players of the listed games
  // only: a reader sharing three results wants to see who decided them, not
  // the season's leaders again. Scoring is read from the aggregate rows, which
  // are kept in step with the event log, so this counts the same whether a
  // game was reported either way.
  const stats = await prisma.playerGameStatistic.groupBy({
    by: ['playerId'],
    where: { gameId: { in: roundGames.map(game => game.id) } },
    _sum: { goals: true, assists: true, points: true },
  });
  // Volleyball keeps no player lines, so its summary has no scorers at all.
  const profile = profileFor(season.league.sportType);
  const players = await prisma.player.findMany({
    where: { id: { in: stats.map(entry => entry.playerId) } },
    select: { id: true, name: true, team: { select: { name: true } } },
  });
  const playerById = new Map(players.map(player => [player.id, player]));

  const topScorers = stats
    .map(entry => {
      const player = playerById.get(entry.playerId);
      const sums = { goals: entry._sum.goals ?? 0, assists: entry._sum.assists ?? 0, points: entry._sum.points ?? 0 };
      const ranked = profile.rankBy.filter((key): key is keyof typeof sums => key in sums);
      return {
        name: player?.name ?? '',
        team: player?.team.name ?? '',
        goals: sums.goals,
        assists: sums.assists,
        points: ranked.reduce((sum, key) => sum + sums[key], 0),
        detail: ranked.length > 1 ? ranked.map(key => sums[key]).join('+') : null,
      };
    })
    .filter(scorer => scorer.name && scorer.points > 0)
    .sort((a, b) => b.points - a.points || b.goals - a.goals)
    .slice(0, TOP_SCORER_LIMIT);

  return {
    seasonId: season.id,
    seasonPath: seasonPath(season),
    seasonName: season.name,
    leagueName: season.league.name,
    round: 'round' in games ? games.round : null,
    results: roundGames.map(game => ({
      homeTeam: game.homeTeam.name,
      awayTeam: game.awayTeam.name,
      homeColor: game.homeTeam.primaryColor,
      awayColor: game.awayTeam.primaryColor,
      homeScore: game.homeScore,
      awayScore: game.awayScore,
      playedOn: game.date,
      confirmed: game.confirmedAt !== null,
    })),
    standings: table.map((row, index) => ({
      rank: index + 1,
      team: row.team.name,
      color: row.team.primaryColor,
      played: row.played,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      points: row.points,
    })),
    topScorers,
  };
};

/** The summary of one round's finished games. */
export const buildRoundSummary = (seasonId: string, round: number) =>
  buildSummary(seasonId, { round });

/**
 * The summary of the games a manager picked. Games that are not finished or
 * belong to another season are left out rather than refused, so the caller
 * decides what to make of a short list.
 */
export const buildGamesSummary = (seasonId: string, gameIds: string[]) =>
  buildSummary(seasonId, { ids: gameIds });

/**
 * Who hears about a round: whoever runs the league, whoever runs a team in it,
 * and every player with an account linked to a roster in it.
 *
 * An address that was never confirmed is left out, as is anyone who has turned
 * the summary off. One person appearing in several of those roles is mailed
 * once.
 */
export const summaryRecipients = async (seasonId: string): Promise<Recipient[]> => {
  const season = await prisma.season.findUnique({
    where: { id: seasonId },
    select: {
      league: { select: { managerId: true } },
      seasonTeams: { select: { teamId: true } },
    },
  });
  if (!season) return [];

  const teamIds = season.seasonTeams.map(entry => entry.teamId);

  const users = await prisma.user.findMany({
    where: {
      active: true,
      emailVerified: true,
      emailDigest: true,
      OR: [
        ...(season.league.managerId ? [{ id: season.league.managerId }] : []),
        { managedTeams: { some: { id: { in: teamIds } } } },
        { playerProfiles: { some: { teamId: { in: teamIds } } } },
      ],
    },
    select: { id: true, name: true, email: true, locale: true },
  });

  return users.map((user) => ({ ...user, locale: localeOf(user.locale) }));
};
