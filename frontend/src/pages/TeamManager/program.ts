import { AttendanceStatus, GameStatus, TeamEventType, type Game, type ResultClaimsView, type TeamEvent } from '@types';
import { zonedDayKey, zonedDaysUntil } from '@/utils/date';

/**
 * One thing the team turns up to. A league fixture and the event that collects
 * its attendance are the same evening, so they are one item with one page.
 */
export interface ProgramItem {
	key: string;
	isMatch: boolean;
	/** Null for a fixture without a date yet. */
	startsAt: string | null;
	game?: Game;
	event?: TeamEvent;
}

export type ProgramFilter = 'all' | 'matches' | 'events';

const time = (item: ProgramItem) => (item.startsAt ? new Date(item.startsAt).getTime() : Infinity);

/** The team's fixtures and its own events as one list, soonest first, undated last. */
export function buildProgram(games: Game[], events: TeamEvent[]): ProgramItem[] {
	const byGame = new Map(events.filter((event) => event.gameId).map((event) => [event.gameId!, event]));
	const known = new Set(games.map((game) => game.id));
	return [
		...games.map((game) => ({
			key: game.id,
			isMatch: true,
			startsAt: game.date ?? null,
			game,
			event: byGame.get(game.id),
		})),
		...events
			.filter((event) => !event.gameId || !known.has(event.gameId))
			.map((event) => ({
				key: event.id,
				isMatch: event.type === TeamEventType.MATCH,
				startsAt: event.startsAt,
				event,
			})),
	].sort((a, b) => time(a) - time(b) || a.key.localeCompare(b.key));
}

/** Started, and nobody has closed it with a result. */
export const awaitsResult = (game: Game, now = Date.now()): boolean =>
	(game.status === GameStatus.SCHEDULED || game.status === GameStatus.IN_PROGRESS) &&
	game.date != null &&
	new Date(game.date).getTime() <= now;

const calledOff = (item: ProgramItem) =>
	item.game?.status === GameStatus.POSTPONED || item.game?.status === GameStatus.CANCELLED;

export interface ProgramSections {
	/** Played, and this team can and has not yet sent the result. */
	missingResult: ProgramItem[];
	thisWeek: ProgramItem[];
	/** After this week, one group per month. */
	later: { month: string; items: ProgramItem[] }[];
	undated: ProgramItem[];
	calledOff: ProgramItem[];
	/** Latest first. */
	past: ProgramItem[];
}

/** Whether the team is the one to send this game's result now. */
export const owesResult = (game: Game | undefined, teamId: string, claims: Record<string, ResultClaimsView>): boolean => {
	const view = game && awaitsResult(game) ? claims[game.id] : undefined;
	return !!view && view.block === null && view.teamIds.includes(teamId) && !view.claims.some((claim) => claim.teamId === teamId);
};

/** Days left in the current week, Sunday included, where the games are played. */
const daysToSunday = () => {
	const weekday = new Date(`${zonedDayKey(new Date())}T00:00:00Z`).getUTCDay();
	return weekday === 0 ? 0 : 7 - weekday;
};

export function sortProgram(
	items: ProgramItem[],
	teamId: string,
	claims: Record<string, ResultClaimsView>,
	now = Date.now()
): ProgramSections {
	const sections: ProgramSections = { missingResult: [], thisWeek: [], later: [], undated: [], calledOff: [], past: [] };
	const weekEnd = daysToSunday();
	for (const item of items) {
		if (calledOff(item)) sections.calledOff.push(item);
		else if (!item.startsAt) sections.undated.push(item);
		else if (owesResult(item.game, teamId, claims)) sections.missingResult.push(item);
		else if (time(item) <= now) sections.past.unshift(item);
		else if (zonedDaysUntil(item.startsAt) <= weekEnd) sections.thisWeek.push(item);
		else {
			const month = zonedDayKey(item.startsAt).slice(0, 7);
			const group = sections.later[sections.later.length - 1];
			if (group?.month === month) group.items.push(item);
			else sections.later.push({ month, items: [item] });
		}
	}
	return sections;
}

export const isUpcoming = (item: ProgramItem, now = Date.now()): boolean =>
	item.startsAt != null && time(item) > now && !calledOff(item);

export interface Tally {
	coming: number;
	maybe: number;
	silent: number;
	notComing: number;
}

export function tallyAnswers(rows: { status: AttendanceStatus }[]): Tally {
	const count = (status: AttendanceStatus) => rows.filter((row) => row.status === status).length;
	return {
		coming: count(AttendanceStatus.ATTENDING),
		maybe: count(AttendanceStatus.MAYBE),
		silent: count(AttendanceStatus.NO_RESPONSE),
		notComing: count(AttendanceStatus.NOT_ATTENDING),
	};
}

export const opponentOf = (game: Game, teamId: string) =>
	game.homeTeamId === teamId ? game.awayTeam : game.homeTeam;

/** Our goals first. Null until the game has a score. */
export const scoreFor = (game: Game, teamId: string): { us: number; them: number } | null => {
	if (game.homeScore == null || game.awayScore == null) return null;
	return game.homeTeamId === teamId
		? { us: game.homeScore, them: game.awayScore }
		: { us: game.awayScore, them: game.homeScore };
};

/** One item's page: a fixture's is the game, anything else has its own. */
export const itemPath = (teamId: string, item: Pick<ProgramItem, 'game' | 'event'>): string => {
	const gameId = item.game?.id ?? item.event?.gameId;
	return gameId ? `/team-management/${teamId}/game/${gameId}` : `/team-management/${teamId}/event/${item.event?.id}`;
};
