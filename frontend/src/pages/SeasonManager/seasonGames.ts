import { GameStatus, SportType, type Game, type PlayoffRound, type SeasonResultClaims } from '@types';

/** A game is over within this time of its start; only then is its result missed. */
const RESULT_DUE_MS = 3 * 60 * 60 * 1000;

/** Volleyball and tennis tables need sets, so their teams do not report scores. */
const NO_TEAM_REPORTS: SportType[] = [SportType.VOLLEYBALL, SportType.TENNIS];
export const teamsReport = (sport?: SportType): boolean => !NO_TEAM_REPORTS.includes(sport ?? SportType.HOCKEY);

/** What the teams reported, by game id. */
export type Claims = Record<string, SeasonResultClaims>;

/**
 * What a game wants from the season manager: to settle a dispute, to confirm
 * a score that is already there, or to enter one nobody has.
 */
export type Need = 'DISAGREE' | 'CONFLICTS_WITH_GAME' | 'NEEDS_WINNER' | 'AGREED' | 'CONFIRM' | 'WAITING' | 'MISSING';

export const NEED_ACTION: Record<Need, 'decide' | 'confirm' | 'enter'> = {
	DISAGREE: 'decide',
	CONFLICTS_WITH_GAME: 'decide',
	NEEDS_WINNER: 'decide',
	AGREED: 'confirm',
	CONFIRM: 'confirm',
	WAITING: 'enter',
	MISSING: 'enter',
};

/**
 * Both teams sent the same score. The server calls it confirmed once the season
 * confirms agreed results by itself, but a game agreed on before that was
 * switched on, or reopened since, still waits.
 */
export const teamsAgree = (claims?: SeasonResultClaims): boolean =>
	claims?.state === 'AGREED' || claims?.state === 'CONFIRMED';

export const isPlayed = (game: Game): boolean => game.status === GameStatus.COMPLETED;

/** Still without a day to play on: never dated, or postponed and not dated again. */
export const needsDate = (game: Game): boolean =>
	game.status === GameStatus.POSTPONED || (game.status === GameStatus.SCHEDULED && !game.date);

export const hasStarted = (game: Game, now = Date.now()): boolean =>
	game.date != null && new Date(game.date).getTime() <= now;

interface NeedOptions {
	/** Waiting for the League plan, a result can be entered but not confirmed. */
	unpaid?: boolean;
	now?: number;
}

export function needOf(game: Game, claims: Claims, { unpaid = false, now = Date.now() }: NeedOptions = {}): Need | null {
	if (game.confirmedAt || game.status === GameStatus.CANCELLED || game.status === GameStatus.POSTPONED) return null;
	const state = claims[game.id]?.state;
	if (state === 'DISAGREE' || state === 'CONFLICTS_WITH_GAME' || state === 'NEEDS_WINNER') return state;
	if (isPlayed(game)) return unpaid ? null : 'CONFIRM';
	if (teamsAgree(claims[game.id])) return 'AGREED';
	if (!hasStarted(game, now - RESULT_DUE_MS)) return null;
	return state === 'WAITING' ? 'WAITING' : 'MISSING';
}

export interface RoundGroup {
	key: string;
	/** Null for a play-off stage and for games without a round. */
	round: number | null;
	stage?: PlayoffRound;
	games: Game[];
}

export interface SeasonSections {
	/** Games waiting for the season manager, oldest first. */
	waiting: { game: Game; need: Need }[];
	/** Being played now. */
	live: Game[];
	/** Dated and ahead, one group per round, the nearest first. */
	upcoming: RoundGroup[];
	undated: RoundGroup[];
	/** Played or called off, the latest first. */
	past: Game[];
}

const time = (game: Game) => (game.date ? new Date(game.date).getTime() : Infinity);

function byRound(games: Game[]): RoundGroup[] {
	const groups = new Map<string, RoundGroup>();
	games.forEach((game) => {
		const stage = game.playoffSeries?.round;
		const round = stage ? null : game.round ?? null;
		const key = stage ?? (round === null ? 'none' : String(round));
		const group = groups.get(key);
		if (group) group.games.push(game);
		else groups.set(key, { key, round, stage, games: [game] });
	});
	return [...groups.values()];
}

/** Every game of the season in exactly one place, by what it needs next. */
export function sortSeason(games: Game[], claims: Claims, options: NeedOptions = {}): SeasonSections {
	const now = options.now ?? Date.now();
	const sections: SeasonSections = { waiting: [], live: [], upcoming: [], undated: [], past: [] };
	const upcoming: Game[] = [];
	const undated: Game[] = [];
	[...games].sort((a, b) => time(a) - time(b)).forEach((game) => {
		const need = needOf(game, claims, { ...options, now });
		if (need) sections.waiting.push({ game, need });
		else if (needsDate(game)) undated.push(game);
		else if (isPlayed(game)) sections.past.push(game);
		else if (game.status === GameStatus.CANCELLED) (game.date && !hasStarted(game, now) ? upcoming : sections.past).push(game);
		else if (game.status === GameStatus.IN_PROGRESS || hasStarted(game, now)) sections.live.push(game);
		else upcoming.push(game);
	});
	sections.upcoming = byRound(upcoming);
	sections.undated = byRound(undated).sort((a, b) => (a.round ?? Infinity) - (b.round ?? Infinity));
	sections.past.sort((a, b) => (b.date ? time(b) : 0) - (a.date ? time(a) : 0));
	return sections;
}
