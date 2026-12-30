/**
 * Public addresses. Leagues, seasons, teams and tournaments carry theirs in
 * `path` (see sync.ts); games and players are addressed by the first eight
 * characters of their id. frontend/src/utils/addresses.ts builds the same
 * addresses for its links; keep the two in step.
 *
 * A record the public cannot find in a list has no `path`. It keeps the long
 * address with its id, which nobody can guess.
 */

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const LETTERS: Record<string, string> = { ß: 'ss', ł: 'l', đ: 'd', ð: 'd', ø: 'o', æ: 'ae', œ: 'oe', þ: 'th', ı: 'i' };
const LONGEST = 60;

export const isId = (value: string): boolean => UUID.test(value);

/** "Vylítým Jindřichův Hradec" -> "vylitym-jindrichuv-hradec"; empty when nothing is left. */
export const slugify = (name: string, longest = LONGEST): string => {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[ßłđðøæœþı]/g, (letter) => LETTERS[letter])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (slug.length <= longest) return slug;
  // Whole words only, unless the first one alone is too long.
  const cut = slug.slice(0, longest + 1).lastIndexOf('-');
  return slug.slice(0, cut > 0 ? cut : longest);
};

type Addressed = { id: string; path?: string | null };
type Named = { name: string } | null | undefined;

export const leaguePath = (league: Addressed): string => league.path ?? `/leagues/${league.id}`;
export const seasonPath = (season: Addressed): string => season.path ?? `/season-detail/${season.id}`;
export const teamPath = (team: Addressed): string => team.path ?? `/teams/${team.id}`;
export const seriesPath = (series: Addressed): string => series.path ?? `/tournaments/${series.id}`;
export const tournamentPath = (tournament: Addressed): string => tournament.path ?? `/tournament/${tournament.id}`;

/** The code alone, never the name: a player's name does not belong in an address. */
export const playerPath = (player: { id: string }, team: { path?: string | null }): string =>
  `/players/${team.path ? player.id.slice(0, 8) : player.id}`;

const gameSlug = (id: string, home: Named, away: Named): string =>
  [slugify(home?.name ?? '', 40), slugify(away?.name ?? '', 40), id.slice(0, 8)].filter(Boolean).join('-');

export const gamePath = (game: { id: string; homeTeam: Named; awayTeam: Named }, season: { path?: string | null }): string =>
  `/games/${season.path ? gameSlug(game.id, game.homeTeam, game.awayTeam) : game.id}`;

export const tournamentGamePath = (
  game: { id: string; homeTeam: Named; awayTeam: Named },
  tournament: { path?: string | null }
): string => `/tournament/games/${tournament.path ? gameSlug(game.id, game.homeTeam, game.awayTeam) : game.id}`;
