import { GameStatus } from '@types';
import { gamePath, tournamentGamePath } from './addresses';

interface LinkedGame {
	id: string;
	status: GameStatus | string;
	homeTeam?: { name: string } | null;
	awayTeam?: { name: string } | null;
}
type Under = { path?: string | null } | null | undefined;

const hasPage = ({ status }: LinkedGame): boolean => status === GameStatus.COMPLETED || status === GameStatus.IN_PROGRESS;

/**
 * The match page for a game that is being or has been played; null for one
 * still to come, which has no page of its own yet.
 */
export const gamePage = (game: LinkedGame & { season?: Under }): string | null => hasPage(game) ? gamePath(game, game.season) : null;

/** The same for a tournament game. */
export const tournamentGamePage = (game: LinkedGame, tournament: Under): string | null =>
	hasPage(game) ? tournamentGamePath(game, tournament) : null;
