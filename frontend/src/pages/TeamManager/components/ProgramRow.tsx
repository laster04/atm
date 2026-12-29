import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { GameStatus } from '@types';
import { APP_TIME_ZONE, formatGameDateTime, formatGameTime, getLocale } from '@/utils/date';
import { awaitsResult, itemPath, opponentOf, owesResult, scoreFor, tallyAnswers, type ProgramItem } from '../program';
import { useWorkspace } from '../workspace';
import { DayTile } from './ui';

const RESULT_TONE = {
	win: 'bg-green-100 text-success-strong',
	draw: 'bg-warning-soft text-warning-strong',
	loss: 'bg-destructive-soft text-destructive-strong',
};

/** One match or training: when, what and where it stands. The whole row opens its page. */
export default function ProgramRow({ item, withMonth }: {
	item: ProgramItem;
	/** Where no heading says which month it is. */
	withMonth?: boolean;
}) {
	const { t, i18n } = useTranslation();
	const { team, claims } = useWorkspace();
	const { game, event } = item;

	const home = game?.homeTeamId === team.id;
	const title = game
		? opponentOf(game, team.id)?.name ?? t('teamManagement.pwa.unknownOpponent')
		: event?.title;
	const day = withMonth && item.startsAt && new Date(item.startsAt).toLocaleDateString(getLocale(i18n.language), {
		timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric',
	});
	// The other team's score is in: ours counts only if it comes in time.
	const sendBy = game && owesResult(game, team.id, claims) && formatGameDateTime(claims[game.id].deadline, i18n.language);
	const text = [
		game && (home ? t('teamHub.program.homeMatch') : t('teamHub.program.awayMatch')),
		day,
		item.startsAt ? formatGameTime(item.startsAt, i18n.language) : t('teamHub.program.noDate'),
		!game && event?.location,
		sendBy && t('resultClaim.sendBy', { until: sendBy }),
	].filter(Boolean).join(' · ');

	const started = item.startsAt != null && new Date(item.startsAt).getTime() <= Date.now();
	const side = () => {
		if (owesResult(game, team.id, claims)) {
			return (
				<span className="flex h-11 shrink-0 items-center rounded-[10px] bg-[color:var(--team)] px-4 text-[14.5px] font-bold text-[color:var(--team-ink)]">
					{t('teamHub.home.write')}
				</span>
			);
		}
		if (game && (game.status === GameStatus.POSTPONED || game.status === GameStatus.CANCELLED)) {
			return (
				<span className={`shrink-0 rounded-lg px-2.5 py-1 text-[13px] font-bold ${game.status === GameStatus.CANCELLED ? RESULT_TONE.loss : RESULT_TONE.draw}`}>
					{t(`admin.tabs.game.status.${game.status}`)}
				</span>
			);
		}
		if (game && awaitsResult(game)) {
			return <span className="max-w-24 shrink-0 text-right text-sm leading-tight text-subtle-foreground">{t('resultClaim.awaitingResult')}</span>;
		}
		const score = game?.status === GameStatus.COMPLETED ? scoreFor(game, team.id) : null;
		if (score) {
			const result = score.us > score.them ? 'win' : score.us === score.them ? 'draw' : 'loss';
			return (
				<span className="flex shrink-0 flex-col items-end gap-1">
					<span className="text-lg font-extrabold leading-none tabular-nums">{score.us}:{score.them}</span>
					<span className={`rounded-md px-2 py-0.5 text-[12.5px] font-bold ${RESULT_TONE[result]}`}>{t(`teamHub.program.${result}`)}</span>
				</span>
			);
		}
		if (!event?.attendances) return null;
		const { coming } = tallyAnswers(event.attendances);
		return coming > 0
			? <span className="shrink-0 text-sm font-bold text-[color:var(--team-text)]">{t(started ? 'teamHub.program.came' : 'teamHub.program.coming', { count: coming })}</span>
			: <span className="shrink-0 text-sm text-subtle-foreground">{t(started ? 'teamHub.program.nobodyCame' : 'teamHub.program.nobodyYet')}</span>;
	};

	return (
		<Link to={itemPath(team.id, item)} className="flex items-center gap-3 px-3 py-[11px]">
			<DayTile date={item.startsAt} tone={item.isMatch ? 'accent' : 'plain'} />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="text-base font-bold leading-snug">{title}</span>
				<span className="text-sm text-subtle-foreground">{text}</span>
			</span>
			{side()}
		</Link>
	);
}
