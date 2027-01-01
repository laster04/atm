import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { formatDateShort, formatGameTime, isBeforeToday } from '@/utils/date';
import { gamePage } from '@/utils/gameLink';
import { GameStatus, type Game } from '@types';
import TeamCrest from './TeamCrest';

/** The word or the time under a game's date. */
export function matchNote(game: Game, t: TFunction, language: string): string {
	switch (game.status) {
		case GameStatus.IN_PROGRESS: return t('public.match.live');
		case GameStatus.COMPLETED: return t('public.match.finished');
		case GameStatus.POSTPONED: return t('public.match.postponed');
		case GameStatus.CANCELLED: return t('public.match.cancelled');
		default:
			if (isBeforeToday(game.date)) return t('public.match.noResult');
			return formatGameTime(game.date, language) ?? '';
	}
}

/** When: the day, and under it the time or how the game stands. */
function MatchWhen({ game, timeOnly }: { game: Game; timeOnly?: boolean }) {
	const { t, i18n } = useTranslation();
	const live = game.status === GameStatus.IN_PROGRESS;
	return (
		<span className="flex flex-col gap-0.5">
			{!timeOnly && <span className="text-[13px] font-bold">{formatDateShort(game.date, i18n.language) ?? t('public.games.noTime')}</span>}
			<span className={`text-[13px] ${live ? 'font-bold text-destructive-strong' : timeOnly ? 'font-semibold' : 'text-subtle-foreground'}`}>
				{matchNote(game, t, i18n.language) || (timeOnly && t('public.games.noTime'))}
			</span>
		</span>
	);
}

interface MatchRowProps {
	game: Game;
	/** A quiet line under the teams: the competition, the parts, the round. */
	caption?: React.ReactNode;
	/** Where the row leads when the game has no page of its own yet. */
	fallback?: string;
	/** In a list that already says the day. */
	timeOnly?: boolean;
}

/**
 * A game in two lines, one team on each, so that neither name has to be cut
 * short on a phone. The date is on the left and the score on the right.
 */
export default function MatchRow({ game, caption, fallback, timeOnly }: MatchRowProps) {
	const scored = game.status === GameStatus.COMPLETED || game.status === GameStatus.IN_PROGRESS;
	const settled = game.status === GameStatus.COMPLETED;
	const home = game.homeScore ?? 0;
	const away = game.awayScore ?? 0;

	const side = (team: Game['homeTeam'], score: number, other: number) => {
		const lost = settled && score < other;
		return (
			<span className="flex min-h-6 items-center gap-2.5">
				{team && <TeamCrest team={team} size={24} />}
				<span className={`min-w-0 flex-1 text-[15px] leading-tight ${lost ? 'text-subtle-foreground' : 'font-semibold'}`}>{team?.name ?? '—'}</span>
				{scored && <span className={`text-[17px] leading-none tabular-nums ${lost ? 'text-subtle-foreground' : 'font-extrabold'}`}>{score}</span>}
			</span>
		);
	};

	const content = (
		<>
			<MatchWhen game={game} timeOnly={timeOnly} />
			<span className="flex min-w-0 flex-col gap-1.5">
				{side(game.homeTeam, home, away)}
				{side(game.awayTeam, away, home)}
				{caption && <span className="text-xs text-subtle-foreground">{caption}</span>}
			</span>
		</>
	);
	const className = 'grid grid-cols-[74px_minmax(0,1fr)] items-center gap-x-2 border-b border-border-subtle px-4 py-3 last:border-0 sm:px-5';
	const href = gamePage(game) ?? fallback;
	return href
		? <Link to={href} className={`${className} transition-colors hover:bg-muted/50`}>{content}</Link>
		: <div className={className}>{content}</div>;
}
