import { Request, Response } from 'express';
import prisma from '../config/database.js';
import { AuthRequest, PathParams } from '../types/index.js';
import { Prisma, SportType } from '@prisma/client';
import { STAT_KEYS, type StatKey, checkStats, profileFor } from '../services/sports/profile.js';
import { toId } from '../utils/ids.js';
import { isAdmin } from '../services/access.js';
import { listedGameWhere, teamSeasonWhere } from '../services/visibility.js';
import { publicPlayerSelect } from '../services/publicView.js';

/**
 * A statistic row belongs to one player on one team in one game, so two people
 * legitimately own it: the manager of the league the game is played in, and the
 * manager of the player's own team. Either is enough.
 */
const mayRecord = (
	req: AuthRequest,
	leagueManagerId: string | null,
	teamManagerId: string | null
): boolean =>
	isAdmin(req.user!) ||
	leagueManagerId === req.user!.id ||
	teamManagerId === req.user!.id;

export const getStatisticsByGameId = async (req: Request<PathParams>, res: Response): Promise<void> => {
	try {
		const { gameId } = req.params;
		const statistics = await prisma.playerGameStatistic.findMany({
			where: { gameId: gameId },
			include: {
				player: {
					select: { ...publicPlayerSelect, team: true }
				}
			},
			orderBy: [
				{ goals: 'desc' },
				{ assists: 'desc' }
			]
		});
		res.json(statistics);
	} catch (error) {
		console.error('Get game statistics error:', error);
		res.status(500).json({ error: 'Failed to fetch game statistics' });
	}
};

export const getStatisticsByPlayerId = async (req: AuthRequest, res: Response): Promise<void> => {
	try {
		const { playerId } = req.params;
		const player = await prisma.player.findUnique({ where: { id: playerId }, select: { teamId: true } });
		if (!player) {
			res.json([]);
			return;
		}
		const statistics = await prisma.playerGameStatistic.findMany({
			where: { playerId: playerId, game: { season: await teamSeasonWhere(req.user, player.teamId) } },
			include: {
				game: {
					include: {
						homeTeam: true,
						awayTeam: true,
						season: { select: { id: true, name: true, path: true } }
					}
				}
			},
			orderBy: { game: { date: 'desc' } }
		});
		res.json(statistics);
	} catch (error) {
		console.error('Get player statistics error:', error);
		res.status(500).json({ error: 'Failed to fetch player statistics' });
	}
};

export const getStatisticById = async (req: Request<PathParams>, res: Response): Promise<void> => {
	try {
		const { id } = req.params;
		const statistic = await prisma.playerGameStatistic.findUnique({
			where: { id: id },
			include: {
				player: {
					select: { ...publicPlayerSelect, team: true }
				},
				game: {
					include: {
						homeTeam: true,
						awayTeam: true,
						season: true
					}
				}
			}
		});

		if (!statistic) {
			res.status(404).json({ error: 'Statistic not found' });
			return;
		}

		res.json(statistic);
	} catch (error) {
		console.error('Get statistic error:', error);
		res.status(500).json({ error: 'Failed to fetch statistic' });
	}
};

export const createStatistic = async (req: AuthRequest, res: Response): Promise<void> => {
	try {
		const { gameId } = req.params;
		const playerId = toId(req.body.playerId);

		if (!playerId) {
			res.status(400).json({ error: 'Player ID is required' });
			return;
		}

		const game = await prisma.game.findUnique({
			where: { id: gameId },
			include: { season: { include: { league: { select: { managerId: true, sportType: true } } } } }
		});
		if (!game) {
			res.status(404).json({ error: 'Game not found' });
			return;
		}

		// Only the numbers this sport keeps: no cards on a hockey line, no fouls in football.
		const stats = checkStats(req.body, profileFor(game.season.league.sportType));
		if (!stats.ok) {
			res.status(400).json({ error: stats.error });
			return;
		}

		// An admin corrects a confirmed game in place; everyone else reopens it first.
		if (game.confirmedAt && !isAdmin(req.user!)) {
			res.status(409).json({
				error: 'This game is confirmed. Reopen it before changing its statistics.'
			});
			return;
		}

		if (game.eventsAuthoritative) {
			res.status(409).json({
				error: 'This game\'s statistics come from its event log. Edit the events instead.'
			});
			return;
		}

		const player = await prisma.player.findUnique({
			where: { id: String(playerId) },
			include: { team: true }
		});
		if (!player) {
			res.status(404).json({ error: 'Player not found' });
			return;
		}

		// Check if player's team is in this game's season
		const teamInSeason = await prisma.seasonTeam.findUnique({
			where: {
				seasonId_teamId: {
					seasonId: game.seasonId,
					teamId: player.teamId
				}
			}
		});
		if (!teamInSeason) {
			res.status(400).json({ error: 'Player does not belong to a team in this game\'s season' });
			return;
		}

		if (game.homeTeamId !== player.teamId && game.awayTeamId !== player.teamId) {
			res.status(400).json({ error: 'Player\'s team is not participating in this game' });
			return;
		}

		if (!mayRecord(req, game.season.league.managerId, player.team.managerId)) {
			res.status(403).json({ error: 'Not authorized to record statistics for this player' });
			return;
		}

		if (game.season.archivedAt) {
			res.status(400).json({ error: 'Cannot modify an archived season' });
			return;
		}

		// Check if statistic already exists for this player in this game
		const existingStatistic = await prisma.playerGameStatistic.findFirst({
			where: {
				gameId: gameId,
				playerId: String(playerId)
			}
		});
		if (existingStatistic) {
			res.status(400).json({ error: 'Statistic already exists for this player in this game' });
			return;
		}

		const statistic = await prisma.playerGameStatistic.create({
			data: {
				gameId: gameId,
				playerId: String(playerId),
				...stats.value
			},
			include: {
				player: {
					select: { ...publicPlayerSelect, team: true }
				}
			}
		});

		res.status(201).json(statistic);
	} catch (error) {
		console.error('Create statistic error:', error);
		res.status(500).json({ error: 'Failed to create statistic' });
	}
};

export const updateStatistic = async (req: AuthRequest, res: Response): Promise<void> => {
	try {
		const { id } = req.params;

		const existingStatistic = await prisma.playerGameStatistic.findUnique({
			where: { id: id },
			include: {
				game: { include: { season: { include: { league: { select: { managerId: true, sportType: true } } } } } },
				player: { include: { team: { select: { managerId: true } } } }
			}
		});
		if (!existingStatistic) {
			res.status(404).json({ error: 'Statistic not found' });
			return;
		}

		if (existingStatistic.game.confirmedAt && !isAdmin(req.user!)) {
			res.status(409).json({
				error: 'This game is confirmed. Reopen it before changing its statistics.'
			});
			return;
		}

		if (existingStatistic.game.eventsAuthoritative) {
			res.status(409).json({
				error: 'This game\'s statistics come from its event log. Edit the events instead.'
			});
			return;
		}
		if (existingStatistic.game.season.archivedAt) {
			res.status(400).json({ error: 'Cannot modify an archived season' });
			return;
		}
		if (!mayRecord(req, existingStatistic.game.season.league.managerId, existingStatistic.player.team.managerId)) {
			res.status(403).json({ error: 'Not authorized to modify this statistic' });
			return;
		}

		const stats = checkStats(req.body, profileFor(existingStatistic.game.season.league.sportType));
		if (!stats.ok) {
			res.status(400).json({ error: stats.error });
			return;
		}

		const statistic = await prisma.playerGameStatistic.update({
			where: { id: id },
			data: stats.value,
			include: {
				player: {
					select: { ...publicPlayerSelect, team: true }
				}
			}
		});

		res.json(statistic);
	} catch (error) {
		if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
			res.status(404).json({ error: 'Statistic not found' });
			return;
		}
		console.error('Update statistic error:', error);
		res.status(500).json({ error: 'Failed to update statistic' });
	}
};

export const deleteStatistic = async (req: AuthRequest, res: Response): Promise<void> => {
	try {
		const { id } = req.params;

		const existingStatistic = await prisma.playerGameStatistic.findUnique({
			where: { id: id },
			include: {
				game: { include: { season: { include: { league: { select: { managerId: true } } } } } },
				player: { include: { team: { select: { managerId: true } } } }
			}
		});
		if (!existingStatistic) {
			res.status(404).json({ error: 'Statistic not found' });
			return;
		}

		if (existingStatistic.game.confirmedAt && !isAdmin(req.user!)) {
			res.status(409).json({
				error: 'This game is confirmed. Reopen it before changing its statistics.'
			});
			return;
		}

		if (existingStatistic.game.eventsAuthoritative) {
			res.status(409).json({
				error: 'This game\'s statistics come from its event log. Edit the events instead.'
			});
			return;
		}
		if (existingStatistic.game.season.archivedAt) {
			res.status(400).json({ error: 'Cannot modify an archived season' });
			return;
		}
		if (!mayRecord(req, existingStatistic.game.season.league.managerId, existingStatistic.player.team.managerId)) {
			res.status(403).json({ error: 'Not authorized to modify this statistic' });
			return;
		}

		await prisma.playerGameStatistic.delete({ where: { id: id } });
		res.json({ message: 'Statistic deleted successfully' });
	} catch (error) {
		if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2025') {
			res.status(404).json({ error: 'Statistic not found' });
			return;
		}
		console.error('Delete statistic error:', error);
		res.status(500).json({ error: 'Failed to delete statistic' });
	}
};

type StatTotals = Record<StatKey, number>;
const emptyTotals = (): StatTotals =>
	Object.fromEntries(STAT_KEYS.map(key => [key, 0])) as StatTotals;

/**
 * Each player's totals over the games the filter picks, ranked the way the
 * sport ranks players: goals plus assists in hockey, goals in football, points
 * scored in basketball. `rankTotal` is that number; when the games span several
 * sports the hockey ranking is used, which is why the statistics page asks for one sport.
 */
async function aggregatePlayerStats(gameFilter: Prisma.GameWhereInput, options?: { limit?: number; teamId?: string }) {
	const games = await prisma.game.findMany({
		where: gameFilter,
		select: { id: true, season: { select: { league: { select: { sportType: true } } } } }
	});
	const gameIds = games.map(g => g.id);
	const sports = new Set<SportType>(games.map(g => g.season.league.sportType));
	const profile = profileFor(sports.size === 1 ? [...sports][0] : 'HOCKEY');

	const statisticFilter: Prisma.PlayerGameStatisticWhereInput = { gameId: { in: gameIds } };
	if (options?.teamId) {
		statisticFilter.player = { teamId: options.teamId };
	}

	const statistics = await prisma.playerGameStatistic.findMany({
		where: statisticFilter,
		include: {
			player: {
				select: { ...publicPlayerSelect, team: true }
			}
		}
	});

	const playerStats = new Map<string, {
		player: typeof statistics[0]['player'];
		totals: StatTotals;
		gamesPlayed: number;
	}>();

	for (const stat of statistics) {
		const entry = playerStats.get(stat.playerId) ?? { player: stat.player, totals: emptyTotals(), gamesPlayed: 0 };
		for (const key of STAT_KEYS) entry.totals[key] += stat[key] ?? 0;
		entry.gamesPlayed += 1;
		playerStats.set(stat.playerId, entry);
	}

	const rankTotal = (totals: StatTotals) => profile.rankBy.reduce((sum, key) => sum + totals[key], 0);
	const sorted = Array.from(playerStats.values())
		.map(ps => ({
			player: ps.player,
			...ps.totals,
			gamesPlayed: ps.gamesPlayed,
			rankTotal: rankTotal(ps.totals),
		}))
		.sort((a, b) =>
			b.rankTotal - a.rankTotal
			|| profile.rankBy.reduce((decided, key) => decided || b[key] - a[key], 0));

	return options?.limit ? sorted.slice(0, options.limit) : sorted;
}

export const getTopScorersBySeason = async (req: Request<PathParams>, res: Response): Promise<void> => {
	try {
		const { seasonId } = req.params;
		const limit = parseInt(req.query.limit as string) || 10;

		const result = await aggregatePlayerStats(
			{ seasonId: seasonId },
			{ limit }
		);
		res.json(result);
	} catch (error) {
		console.error('Get top scorers error:', error);
		res.status(500).json({ error: 'Failed to fetch top scorers' });
	}
};

export const getScorersBySeasonAndTeam = async (req: Request<PathParams>, res: Response): Promise<void> => {
	try {
		const { seasonId, teamId } = req.params;

		const result = await aggregatePlayerStats(
			{
				seasonId: seasonId,
				OR: [{ homeTeamId: teamId }, { awayTeamId: teamId }]
			},
			{ teamId: teamId }
		);
		res.json(result);
	} catch (error) {
		console.error('Get team scorers error:', error);
		res.status(500).json({ error: 'Failed to fetch team scorers' });
	}
};

export const getArchivedPlayerStats = async (req: Request<PathParams>, res: Response): Promise<void> => {
	try {
		const { seasonId } = req.params;
		const teamId = req.query.teamId ? req.query.teamId as string : undefined;

		const rows = await prisma.seasonArchivePlayerStat.findMany({
			where: {
				seasonId: seasonId,
				...(teamId && { teamId })
			},
			include: { team: { select: { path: true } } },
			orderBy: [{ goals: 'desc' }, { assists: 'desc' }]
		});
		const season = await prisma.season.findUnique({
			where: { id: seasonId },
			select: { league: { select: { sportType: true } } }
		});
		const profile = profileFor(season?.league.sportType);

		const result = rows.map(row => ({
			player: {
				id: row.playerId ?? -row.id,
				name: row.playerName,
				number: row.playerNumber,
				team: { id: row.teamId ?? -row.id, name: row.teamName, path: row.team?.path ?? null }
			},
			goals: row.goals,
			assists: row.assists,
			penaltyMinutes: row.penaltyMinutes,
			yellowCards: row.yellowCards,
			redCards: row.redCards,
			points: row.points,
			fouls: row.fouls,
			gamesPlayed: row.gamesPlayed,
			rankTotal: profile.rankBy.reduce((sum, key) => sum + row[key], 0)
		})).sort((a, b) => b.rankTotal - a.rankTotal);

		res.json(result);
	} catch (error) {
		console.error('Get archived player stats error:', error);
		res.status(500).json({ error: 'Failed to fetch archived player stats' });
	}
};

/**
 * Scoring leaders across the whole app rather than inside one season — the
 * public statistics page. Unnarrowed it ranks every game on record, so the
 * league, season and sport filters are what keep the board meaningful.
 */
export const getTopScorers = async (req: AuthRequest, res: Response): Promise<void> => {
	try {
		const { leagueId, seasonId, sport } = req.query as Record<string, string | undefined>;
		const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);

		const season: Prisma.SeasonWhereInput = {
			...(seasonId && { id: seasonId }),
			...(leagueId && { leagueId }),
			...(sport && { league: { sportType: sport as any } }),
		};

		const listed = listedGameWhere(req.user);
		const result = await aggregatePlayerStats(
			Object.keys(season).length > 0 ? { AND: [{ season }, listed] } : listed,
			{ limit }
		);
		res.json(result);
	} catch (error) {
		console.error('Get top scorers error:', error);
		res.status(500).json({ error: 'Failed to fetch top scorers' });
	}
};
