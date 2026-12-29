import { useTranslation } from 'react-i18next';
import { GameStatus, type Game } from '@types';
import { formatDateRange, formatGameDateTime, formatGameTime } from '@/utils/date';
import { teamsAgree, type Need, type RoundGroup } from '../seasonGames';
import { useSeason } from '../workspace';

/** How games, rounds and what they wait for read, the same on every screen. */
export function useGameText() {
	const { t, i18n } = useTranslation();
	const { claims } = useSeason();

	const teams = (game: Game) => `${game.homeTeam?.name} – ${game.awayTeam?.name}`;

	const round = ({ round: number, stage }: Pick<RoundGroup, 'round' | 'stage'>) =>
		stage
			? t('playoff.gameLabel', { round: t(`playoff.rounds.${stage}`) })
			: number === null ? t('seasonManagement.games.noRound') : t('seasonManagement.games.round', { n: number });

	/** "Round 6 · 1–3 January"; without rounds only the days. */
	const roundTitle = (group: RoundGroup, single: boolean) => {
		const dates = group.games.flatMap((game) => (game.date ? [game.date] : [])).sort();
		const days = dates.length > 0 && formatDateRange(dates[0], dates[dates.length - 1], i18n.language);
		return [(!single || group.key !== 'none') && round(group), days].filter(Boolean).join(' · ') || round(group);
	};

	const score = (game: Game) => {
		const agreed = teamsAgree(claims[game.id]) && claims[game.id].claims[0];
		return agreed ? `${agreed.homeScore}:${agreed.awayScore}` : `${game.homeScore ?? 0}:${game.awayScore ?? 0}`;
	};

	const need = (game: Game, what: Need) => {
		const sender = claims[game.id]?.claims[0]?.teamId;
		const until = what === 'WAITING' ? formatGameDateTime(claims[game.id]?.deadline, i18n.language) : null;
		return t(`seasonHub.needs.${until ? 'WAITING_UNTIL' : what}`, {
			score: score(game),
			until,
			team: sender === game.awayTeamId ? game.awayTeam?.name : game.homeTeam?.name,
		});
	};

	/** Time and place, or why there is none. */
	const when = (game: Game) => [
		game.status === GameStatus.POSTPONED
			? t('seasonHub.games.postponed')
			: game.date ? formatGameTime(game.date, i18n.language) : t('seasonHub.games.noDate'),
		game.location,
	].filter(Boolean).join(' · ');

	return { teams, round, roundTitle, need, when };
}
