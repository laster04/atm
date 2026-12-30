import { addressApi } from '@/services/api';

/**
 * Public addresses. The API sends the readable one of a league, season, team
 * or tournament as `path`; it is missing while the public cannot find the
 * record in a list, and the page then lives at its id. Games and players are
 * addressed by the first eight characters of their id.
 *
 * backend/src/services/addresses/paths.ts builds the same addresses for
 * redirects, the sitemap and e-mails; keep the two in step.
 */

type Addressed = { id: string; path?: string | null };
type Named = { name: string } | null | undefined;
type Under = { path?: string | null } | null | undefined;

const ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const LETTERS: Record<string, string> = { ß: 'ss', ł: 'l', đ: 'd', ð: 'd', ø: 'o', æ: 'ae', œ: 'oe', þ: 'th', ı: 'i' };

// Which record each address seen so far belongs to, so following a link never
// has to ask. The web server adds the page's own (server.mjs).
const known = new Map<string, string>();
const { address, record } = document.documentElement.dataset;
if (address && record) known.set(address, record);

const at = (path: string, id: string): string => {
	known.set(path, id);
	return path;
};

const slugify = (name: string, longest: number): string => {
	const slug = name
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f'’]/g, '')
		.replace(/[ßłđðøæœþı]/g, (letter) => LETTERS[letter])
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	if (slug.length <= longest) return slug;
	const cut = slug.slice(0, longest + 1).lastIndexOf('-');
	return slug.slice(0, cut > 0 ? cut : longest);
};

export const leaguePath = (league: Addressed): string => at(league.path ?? `/leagues/${league.id}`, league.id);
export const seasonPath = (season: Addressed): string => at(season.path ?? `/season-detail/${season.id}`, season.id);
export const teamPath = (team: Addressed): string => at(team.path ?? `/teams/${team.id}`, team.id);
export const seriesPath = (series: Addressed): string => at(series.path ?? `/tournaments/${series.id}`, series.id);
export const tournamentPath = (tournament: Addressed): string => at(tournament.path ?? `/tournament/${tournament.id}`, tournament.id);

/** The code alone, never the name: a player's name does not belong in an address. */
export const playerPath = (player: { id: string }, team: Under): string =>
	at(`/players/${team?.path ? player.id.slice(0, 8) : player.id}`, player.id);

interface AddressedGame { id: string; homeTeam?: Named; awayTeam?: Named }

const gameSlug = ({ id, homeTeam, awayTeam }: AddressedGame, under: Under): string => under?.path
	? [slugify(homeTeam?.name ?? '', 40), slugify(awayTeam?.name ?? '', 40), id.slice(0, 8)].filter(Boolean).join('-')
	: id;

export const gamePath = (game: AddressedGame, season: Under): string => at(`/games/${gameSlug(game, season)}`, game.id);
export const tournamentGamePath = (game: AddressedGame, tournament: Under): string =>
	at(`/tournament/games/${gameSlug(game, tournament)}`, game.id);

/** The id behind an address, when it is written in it or already known. */
export const idAt = (pathname: string): string | undefined => {
	const path = pathname.replace(/\/+$/, '');
	return ID.exec(path)?.[0].toLowerCase() ?? known.get(path);
};

/** Asks the API what is at an address; null when there is nothing for this viewer. */
export const lookUp = async (pathname: string): Promise<string | null> => {
	const path = pathname.replace(/\/+$/, '');
	try {
		const { data } = await addressApi.resolve(path);
		known.set(path, data.id);
		return data.id;
	} catch (error) {
		if ((error as { response?: { status?: number } }).response?.status !== 404) console.error('Failed to look up the address:', error);
		return null;
	}
};
