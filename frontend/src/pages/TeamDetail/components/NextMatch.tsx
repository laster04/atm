import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import { Panel, TeamCrest, matchNote } from '@/components/public';
import { teamPath } from '@/utils/addresses';
import { formatDateShort, zonedDaysUntil } from '@/utils/date';
import { gamePage } from '@/utils/gameLink';
import { GameStatus, type Game } from '@types';

/** The team's next match, or the one it is playing right now. */
export default function NextMatch({ game, teamId }: { game: Game; teamId: string }) {
	const { t, i18n } = useTranslation();
	const live = game.status === GameStatus.IN_PROGRESS;
	const days = game.date ? zonedDaysUntil(game.date) : null;
	const href = gamePage(game);

	const side = (team: Game['homeTeam']) => {
		const content = (
			<>
				{team && <TeamCrest team={team} size={56} />}
				<span className="text-[15px] font-bold leading-tight [overflow-wrap:anywhere]">{team?.name ?? '—'}</span>
			</>
		);
		const className = 'flex min-w-0 flex-col items-center gap-2 text-center';
		return team && team.id !== teamId
			? <Link to={teamPath(team)} className={`${className} hover:text-primary`}>{content}</Link>
			: <div className={className}>{content}</div>;
	};

	return (
		<Panel title={live ? t('public.landing.todayTitle') : t('teamDetail.games.next')}>
			<div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
				{side(game.homeTeam)}
				<div className="flex flex-col items-center gap-1 pt-2 text-center">
					<span className="text-[28px] font-extrabold leading-none tabular-nums tracking-tight">
						{live ? `${game.homeScore ?? 0}:${game.awayScore ?? 0}` : matchNote(game, t, i18n.language)}
					</span>
					<span className={`text-sm ${live ? 'font-bold text-destructive-strong' : 'font-semibold'}`}>
						{live ? t('public.match.live') : formatDateShort(game.date, i18n.language)}
					</span>
					{!live && days !== null && days >= 0 && days <= 30 && (
						<span className="text-[13px] text-subtle-foreground">
							{new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' }).format(days, 'day')}
						</span>
					)}
				</div>
				{side(game.awayTeam)}
			</div>
			{game.location && (
				<p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-subtle-foreground">
					<MapPin className="size-4 shrink-0" aria-hidden />
					{game.location}
				</p>
			)}
			{live && href && (
				<Link to={href} className="mt-4 flex h-11 items-center justify-center rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground hover:opacity-90">
					{t('teamDetail.games.follow')}
				</Link>
			)}
		</Panel>
	);
}
