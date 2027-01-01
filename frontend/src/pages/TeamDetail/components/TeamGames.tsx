import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Panel, TeamCrest, matchNote } from '@/components/public';
import { formatDateShort } from '@/utils/date';
import { resultOf, type Result } from '@/utils/form';
import { gamePage } from '@/utils/gameLink';
import { GameStatus, type Game } from '@types';

const SHOWN = 5;
const TONE: Record<Result, string> = { W: 'text-success-strong', D: 'text-subtle-foreground', L: 'text-destructive-strong' };

interface TeamGamesProps {
	title: string;
	games: Game[];
	teamId: string;
	action?: React.ReactNode;
	/** Under the rows, e.g. how many games have no date yet. */
	note?: string;
}

/** Games from the team's side: the opponent by its full name and the team's own score first. */
export default function TeamGames({ title, games, teamId, action, note }: TeamGamesProps) {
	const { t, i18n } = useTranslation();
	const [all, setAll] = useState(false);

	return (
		<Panel flush title={title} action={action}>
			{games.slice(0, all ? undefined : SHOWN).map((game) => {
				const home = game.homeTeamId === teamId;
				const opponent = home ? game.awayTeam : game.homeTeam;
				const played = game.status === GameStatus.COMPLETED;
				const result = resultOf(game, teamId);
				const href = gamePage(game);
				const className = 'grid min-h-[60px] grid-cols-[72px_24px_minmax(0,1fr)_auto] items-center gap-x-2.5 border-b border-border-subtle px-4 py-2.5 last:border-0 sm:px-5';
				const content = (
					<>
						<span className="text-[13px] font-bold">{formatDateShort(game.date, i18n.language) ?? t('public.games.noTime')}</span>
						{opponent ? <TeamCrest team={opponent} size={24} /> : <span />}
						<span className="flex min-w-0 flex-col">
							<span className="text-[15px] font-semibold leading-tight">{opponent?.name ?? '—'}</span>
							<span className="text-[13px] text-subtle-foreground">{t(home ? 'public.match.home' : 'public.match.away')}</span>
						</span>
						{played ? (
							<span className="flex flex-col items-end">
								<span className="text-[17px] font-extrabold leading-tight tabular-nums">
									{(home ? game.homeScore : game.awayScore) ?? 0}:{(home ? game.awayScore : game.homeScore) ?? 0}
								</span>
								<span className={`text-xs font-bold ${TONE[result]}`}>{t(`public.match.result.${result}`)}</span>
							</span>
						) : (
							<span className="text-[15px] font-semibold tabular-nums">{matchNote(game, t, i18n.language)}</span>
						)}
					</>
				);
				return href
					? <Link key={game.id} to={href} className={`${className} transition-colors hover:bg-muted/50`}>{content}</Link>
					: <div key={game.id} className={className}>{content}</div>;
			})}
			{!all && games.length > SHOWN && (
				<div className="border-t border-border-subtle p-3">
					<button type="button" onClick={() => setAll(true)} className="h-11 w-full rounded-xl text-sm font-semibold text-primary hover:bg-muted">
						{t('teamDetail.showAll', { count: games.length })}
					</button>
				</div>
			)}
			{note && <p className="border-t border-border-subtle px-4 py-3 text-[13px] text-subtle-foreground sm:px-5">{note}</p>}
		</Panel>
	);
}
