import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Banknote, ClipboardList, MessageCircle, Plus, Send, UserPlus, Users } from 'lucide-react';
import TeamCrest from '@components/public/TeamCrest';
import { AttendanceStatus } from '@types';
import { APP_TIME_ZONE, formatDateShort, formatGameDateTime, formatGameTime, getLocale, zonedDaysUntil } from '@/utils/date';
import { isUpcoming, itemPath, opponentOf, owesResult, tallyAnswers, type ProgramItem } from '../program';
import { useWorkspace } from '../workspace';
import PlayerLinksSheet from './PlayerLinksSheet';
import ProgramRow from './ProgramRow';
import Shell, { HomeHeader, tabPath } from './Shell';
import TeamChecklist from './TeamChecklist';
import { AnswerBar, AnswerCounts, card, Empty, mainButton, quickIcon, quickLink, rows, Section, TaskList, type Task } from './ui';

/** Whether the silent players of a match are worth chasing yet. */
const REMIND_DAYS = 14;

/** What to do now, the next match and the things done most often. */
export default function HomeTab() {
	const { t, i18n } = useTranslation();
	const { team, players, events, overview, claims, program, owed, isOwn, seesPayments, refresh, setPaymentType } = useWorkspace();
	const [sheet, setSheet] = useState<'remind' | 'links' | null>(null);

	const upcoming = program.filter((item) => isUpcoming(item));
	const nextMatch = upcoming.find((item) => item.isMatch);
	const following = upcoming.filter((item) => item !== nextMatch).slice(0, 3);
	const missing = program.filter((item) => owesResult(item.game, team.id, claims)).reverse();

	const answers = nextMatch?.event?.attendances ?? [];
	const tally = tallyAnswers(answers);
	const silent = answers.filter((row) => row.status === AttendanceStatus.NO_RESPONSE);
	const soon = !!nextMatch && zonedDaysUntil(nextMatch.startsAt!) <= REMIND_DAYS;
	// A team that has never used attendance is offered it, not told off about it.
	const usesAttendance = (events ?? []).some((event) =>
		event.attendances?.some((row) => row.status !== AttendanceStatus.NO_RESPONSE));
	const debtors = (overview?.players ?? []).filter((p) => Object.values(p.matches).includes('OWES')).length;

	const nameOf = (item: ProgramItem) =>
		(item.game && opponentOf(item.game, team.id)?.name) ?? item.event?.title ?? t('teamManagement.pwa.unknownOpponent');

	const countdown = (iso: string) => {
		const days = zonedDaysUntil(iso);
		if (days <= 0) return t('teamManagement.pwa.today');
		if (days === 1) return t('teamManagement.pwa.tomorrow');
		return t('teamManagement.pwa.inDays', { count: days });
	};

	const whereAndWhen = (item: ProgramItem) => {
		const home = item.game?.homeTeamId === team.id;
		const day = new Date(item.startsAt!).toLocaleDateString(getLocale(i18n.language), {
			timeZone: APP_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'numeric',
		});
		return [
			item.game && (home ? t('teamManagement.pwa.home') : t('teamManagement.pwa.away')),
			`${day}, ${formatGameTime(item.startsAt, i18n.language)}`,
			item.event?.location ?? item.game?.location,
		].filter(Boolean).join(' · ');
	};

	const tasks: Task[] = [
		...missing.map((item) => ({
			id: item.key,
			icon: ClipboardList,
			tone: 'urgent' as const,
			title: t('teamHub.home.sendResult'),
			// The other team's score is in and counts unless ours comes in time.
			text: item.game && claims[item.game.id]?.deadline
				? `${nameOf(item)}, ${t('resultClaim.sendBy', { until: formatGameDateTime(claims[item.game.id].deadline, i18n.language) })}`
				: [nameOf(item), formatDateShort(item.startsAt, i18n.language)].join(', '),
			action: t('teamHub.home.write'),
			to: itemPath(team.id, item),
		})),
		...(soon && usesAttendance && silent.length > 0 ? [{
			id: 'silent',
			icon: Users,
			tone: 'normal' as const,
			title: t('teamHub.home.unanswered', { count: silent.length }),
			text: [formatDateShort(nextMatch!.startsAt, i18n.language), nameOf(nextMatch!)].join(', '),
			action: t('teamHub.home.remind'),
			run: () => setSheet('remind'),
		}] : []),
		...(seesPayments && owed > 0 ? [{
			id: 'owed',
			icon: Banknote,
			tone: 'normal' as const,
			title: t('teamManagement.attendance.owed', { count: owed }),
			text: t('teamHub.home.fromPlayers', { count: debtors }),
			action: t('teamHub.home.show'),
			to: tabPath(team.id, 'payments'),
		}] : []),
	];

	const checklist = isOwn && <TeamChecklist onSendLinks={() => setSheet('links')} />;

	return (
		<Shell tab="home" replace wide header={<HomeHeader />}>
			<div className="flex flex-col gap-[22px] lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-7">
				<div className="flex flex-col gap-[22px] lg:gap-7">
					{/* Without players there is nothing to manage yet, so setting up comes first. */}
					{players.length === 0 && checklist}

					{isOwn && (tasks.length > 0 || players.length > 0) && (
						<Section title={t('teamHub.home.waiting')} aside={tasks.length > 0 && t('teamHub.home.things', { count: tasks.length })}>
							{tasks.length === 0 ? (
								<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamHub.home.allDone')}</p>
							) : (
								<TaskList tasks={tasks} />
							)}
						</Section>
					)}

					<Section title={t('teamManagement.pwa.nextGame')} aside={nextMatch && countdown(nextMatch.startsAt!)}>
						{nextMatch ? (
							<div className={`${card} flex flex-col gap-3.5 p-4`}>
								<div className="flex items-center gap-3">
									{nextMatch.game && (
										<TeamCrest team={{ name: nameOf(nextMatch), logo: opponentOf(nextMatch.game, team.id)?.logo, primaryColor: opponentOf(nextMatch.game, team.id)?.primaryColor }} size={48} />
									)}
									<div className="min-w-0 flex-1">
										<h3 className="text-xl font-extrabold leading-tight tracking-tight">{nameOf(nextMatch)}</h3>
										<p className="text-[14.5px] text-subtle-foreground">{whereAndWhen(nextMatch)}</p>
									</div>
								</div>
								{answers.length > 0 && usesAttendance && (
									<div className="flex flex-col gap-2">
										<AnswerBar tally={tally} />
										<AnswerCounts tally={tally} />
									</div>
								)}
								<Link to={itemPath(team.id, nextMatch)} className={mainButton}>{t('teamHub.home.openMatch')}</Link>
							</div>
						) : (
							<Empty>{t('teamManagement.pwa.noScheduledGame')}</Empty>
						)}
					</Section>

					{players.length > 0 && checklist}
				</div>

				<div className="flex flex-col gap-[22px] lg:gap-7">
					<Section title={t('teamHub.home.quick')}>
						<div className="grid grid-cols-2 gap-2.5">
							<Link to={tabPath(team.id, 'program', 'add=1')} className={quickLink}>
								<Plus className={quickIcon} aria-hidden />
								{t('teamHub.home.addTraining')}
							</Link>
							<Link to={`/team-management/${team.id}/player/new`} className={quickLink}>
								<UserPlus className={quickIcon} aria-hidden />
								{t('teamManagement.pwa.addPlayer')}
							</Link>
							<button type="button" onClick={() => setSheet('links')} className={quickLink}>
								<Send className={quickIcon} aria-hidden />
								{t('teamHub.home.sendLinks')}
							</button>
							{team.chatUrl ? (
								<a href={team.chatUrl} target="_blank" rel="noreferrer" className={quickLink}>
									<MessageCircle className={quickIcon} aria-hidden />
									{t('teamHub.home.openChat')}
								</a>
							) : (
								<Link to={tabPath(team.id, 'team', 'view=chat')} className={quickLink}>
									<MessageCircle className={quickIcon} aria-hidden />
									{t('teamHub.home.connectChat')}
								</Link>
							)}
						</div>
					</Section>

					{following.length > 0 && (
						<Section
							title={t('teamHub.home.upNext')}
							aside={<Link to={tabPath(team.id, 'program')} className="font-bold text-[color:var(--team-text)]">{t('teamHub.home.wholeProgram')}</Link>}
						>
							<div className={rows}>
								{following.map((item) => <ProgramRow key={item.key} item={item} withMonth />)}
							</div>
						</Section>
					)}
				</div>
			</div>

			{sheet && (
				<PlayerLinksSheet
					players={sheet === 'remind' ? silent.map((row) => row.player).filter((p) => p != null) : overview?.players ?? players}
					payments={seesPayments && sheet === 'links'}
					title={sheet === 'remind'
						? t('teamManagement.attendance.links.remindTitle')
						: t('teamManagement.attendance.links.open')}
					remindAbout={sheet === 'remind' && nextMatch
						? `${nextMatch.event?.title} (${formatGameDateTime(nextMatch.startsAt, i18n.language)})`
						: undefined}
					onPaymentType={setPaymentType}
					onClose={() => {
						setSheet(null);
						void refresh();
					}}
				/>
			)}
		</Shell>
	);
}
