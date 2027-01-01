import { GameStatus, type Game } from '@types';
import { isBeforeToday } from './date';

export type Result = 'W' | 'D' | 'L';

const time = (game: Game) => (game.date ? new Date(game.date).getTime() : null);
/** Soonest first; a game without a date comes last. */
export const byDate = (a: Game, b: Game): number => (time(a) ?? Infinity) - (time(b) ?? Infinity) || 0;
/** Newest first; a game without a date still comes last. */
export const byDateDesc = (a: Game, b: Game): number => (time(b) ?? -Infinity) - (time(a) ?? -Infinity) || 0;

/** How a finished game went for this team, from its own side of the score. */
export function resultOf(game: Game, teamId: string): Result {
	const home = game.homeTeamId === teamId;
	const own = (home ? game.homeScore : game.awayScore) ?? 0;
	const other = (home ? game.awayScore : game.homeScore) ?? 0;
	return own > other ? 'W' : own < other ? 'L' : 'D';
}

/** A team's last results, the newest at the end. */
export const lastResults = (games: Game[], teamId: string, count: number): Result[] =>
	games
		.filter((game) => game.status === GameStatus.COMPLETED && (game.homeTeamId === teamId || game.awayTeamId === teamId))
		.sort(byDateDesc)
		.slice(0, count)
		.reverse()
		.map((game) => resultOf(game, teamId));

/**
 * Where a visitor looks for a game: a played one among the results, and so one
 * whose day has passed without a score. One being played is still on the
 * programme, and so is a postponed one, which waits for a new date.
 */
export const isPast = (game: Game): boolean =>
	game.status === GameStatus.COMPLETED ||
	(isBeforeToday(game.date) && game.status !== GameStatus.IN_PROGRESS && game.status !== GameStatus.POSTPONED);

/** On the programme, but nobody knows yet when. */
export const isUndated = (game: Game): boolean =>
	!isPast(game) && (!game.date || (game.status === GameStatus.POSTPONED && isBeforeToday(game.date)));
