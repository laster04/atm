import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import TeamCrest from '@components/public/TeamCrest';
import { DayTile } from '@/components/manager/ui';
import { GameStatus, type Game } from '@types';
import { formatDateRange } from '@/utils/date';
import { isPlayed, NEED_ACTION, type Need } from '../seasonGames';
import { useSeason } from '../workspace';
import { useGameText } from './gameText';
import { gamePath } from './Shell';

/** One game: when, who and where it stands. The whole row opens its page. */
export default function GameRow({ game, need, withDate }: {
	game: Game;
	need?: Need;
	/** Where no heading says which days these are. */
	withDate?: boolean;
}) {
	const { t, i18n } = useTranslation();
	const { season } = useSeason();
	const text = useGameText();

	const live = game.status === GameStatus.IN_PROGRESS;
	const cancelled = game.status === GameStatus.CANCELLED;
	const scored = (isPlayed(game) || live) && game.homeScore != null && game.awayScore != null;
	const date = withDate && game.date && game.status !== GameStatus.POSTPONED && formatDateRange(game.date, game.date, i18n.language);
	const detail = need
		? text.need(game, need)
		: [date, isPlayed(game) ? text.round({ round: game.round ?? null, stage: game.playoffSeries?.round }) : text.when(game)].filter(Boolean).join(' · ');

	const side = (team: Game['homeTeam'], score?: number | null) => (
		<span className="flex items-center gap-2">
			{team && <TeamCrest team={team} size={22} />}
			<span className={`min-w-0 flex-1 text-[15.5px] font-bold leading-tight ${cancelled ? 'text-subtle-foreground line-through' : ''}`}>{team?.name}</span>
			{scored && <span className="shrink-0 text-[17px] font-extrabold leading-tight tabular-nums">{score}</span>}
		</span>
	);

	return (
		<Link to={gamePath(season.id, game.id)} className="flex items-center gap-3 px-3 py-[11px]">
			<DayTile
				date={game.status === GameStatus.POSTPONED ? null : game.date ?? null}
				tone={need ? 'urgent' : isPlayed(game) || cancelled ? 'plain' : 'accent'}
			/>
			<span className="flex min-w-0 flex-1 flex-col gap-1">
				{side(game.homeTeam, game.homeScore)}
				{side(game.awayTeam, game.awayScore)}
				<span className={`text-sm ${need ? 'font-semibold text-destructive-strong' : 'text-subtle-foreground'}`}>
					{cancelled ? `${t('tm.status.CANCELLED')} · ${detail}` : live ? t('seasonHub.games.live') : detail}
				</span>
			</span>
			{need && (
				<span className="flex h-11 shrink-0 items-center rounded-[10px] bg-[color:var(--team)] px-3.5 text-[14.5px] font-bold text-[color:var(--team-ink)]">
					{t(`seasonHub.actions.${NEED_ACTION[need]}`)}
				</span>
			)}
		</Link>
	);
}
