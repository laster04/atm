import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { APP_TIME_ZONE, getLocale } from '@/utils/date';
import { opponentOf } from '../program';
import { useWorkspace } from '../workspace';
import AttendanceTable from './AttendanceTable';
import PlayerLinksSheet from './PlayerLinksSheet';
import Shell, { DetailHeader, TabHeader, tabPath } from './Shell';
import { card, Empty, mainButton, PaidButton, rows, Section } from './ui';

/**
 * Who still owes for a match played. For the league side, which does not see
 * payments, the same place holds the attendance table.
 */
export default function PaymentsTab() {
	const { t, i18n } = useTranslation();
	const { team, overview, owed, seesPayments, setPaid, refresh, setPaymentType } = useWorkspace();
	const [params] = useSearchParams();
	const [sheet, setSheet] = useState(false);
	// Ticked here and now: they stay in place, so that a slip can be taken back.
	const [touched, setTouched] = useState<string[]>([]);

	if (!seesPayments) {
		return (
			<Shell tab="payments" replace header={<TabHeader title={t('teamHub.nav.attendance')} />}>
				<AttendanceTable />
			</Shell>
		);
	}
	if (params.get('view') === 'table') {
		return (
			<Shell
				tab="payments"
				wide
				header={<DetailHeader fallback={tabPath(team.id, 'payments')} backLabel={t('common.back')} title={t('teamHub.payments.table')} />}
			>
				<AttendanceTable />
			</Shell>
		);
	}

	const games = new Map((team.games ?? []).map((game) => [game.id, game]));
	const matchName = (match: { title: string; gameId: string | null }) => {
		const game = match.gameId ? games.get(match.gameId) : undefined;
		return (game && opponentOf(game, team.id)?.name) ?? match.title;
	};
	const day = (iso: string) =>
		new Date(iso).toLocaleDateString(getLocale(i18n.language), { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric' });

	const players = overview?.players ?? [];
	const debts = players.flatMap((player) =>
		(overview?.matches ?? [])
			.filter((match) => player.matches[match.id] === 'OWES' || touched.includes(`${match.id}/${player.id}`))
			.map((match) => ({ key: `${match.id}/${player.id}`, player, match, paid: player.matches[match.id] === 'PAID' })));

	const count = (type: string | null) => players.filter((player) => (player.paymentType ?? null) === type).length;
	const perMatch = count('PER_MATCH');
	const used = perMatch > 0 || players.some((player) => Object.values(player.matches).some((cell) => cell !== 'CAME'));

	return (
		<Shell tab="payments" replace header={<TabHeader title={t('teamHub.nav.payments')} />}>
			{!overview ? (
				<p role="alert" className="text-destructive-strong">{t('teamManagement.attendance.loadError')}</p>
			) : players.length === 0 ? (
				<Empty>{t('teamHub.players.empty')}</Empty>
			) : !used ? (
				<div className={`${card} flex flex-col gap-3.5 p-4`}>
					<h2 className="text-lg font-extrabold tracking-tight">{t('teamHub.payments.setupTitle')}</h2>
					<p className="text-subtle-foreground">{t('teamHub.payments.setup')}</p>
					<button type="button" onClick={() => setSheet(true)} className={mainButton}>{t('teamHub.payments.setupAction')}</button>
				</div>
			) : (
				<div className="flex flex-col gap-[22px]">
					{owed > 0 ? (
						<p className="flex items-baseline gap-2.5">
							<b className="text-[52px] font-extrabold leading-none tracking-tight tabular-nums">{owed}</b>
							<span className="text-lg font-bold leading-snug">{t('teamHub.payments.missing', { count: owed })}</span>
						</p>
					) : (
						<p className="text-2xl font-extrabold tracking-tight">{t('teamManagement.attendance.allPaid')}</p>
					)}

					{debts.length > 0 && (
						<Section title={t('teamHub.payments.who')}>
							<div className={rows}>
								{debts.map(({ key, player, match, paid }) => (
									<div key={key} className="flex min-h-[60px] items-center gap-2.5 px-3 py-2">
										<Link
											to={match.gameId ? `/team-management/${team.id}/game/${match.gameId}` : `/team-management/${team.id}/event/${match.id}`}
											className="flex min-w-0 flex-1 flex-col"
										>
											<span className="truncate font-semibold">{player.name}</span>
											<span className="truncate text-sm text-subtle-foreground">{matchName(match)}, {day(match.startsAt)}</span>
										</Link>
										<PaidButton
											name={`${player.name}, ${day(match.startsAt)}`}
											paid={paid}
											onToggle={() => {
												setTouched((prev) => (prev.includes(key) ? prev : [...prev, key]));
												void setPaid(match.id, player.id, !paid);
											}}
										/>
									</div>
								))}
							</div>
						</Section>
					)}

					<Section title={t('teamHub.payments.how')}>
						<div className={rows}>
							<button type="button" onClick={() => setSheet(true)} className="flex w-full items-center gap-3 p-3.5 text-left">
								<span className="flex-1">
									<span className="block"><b>{perMatch}</b> {t('teamHub.payments.perMatch', { count: perMatch })}</span>
									<span className="block"><b>{count('LONG_TERM')}</b> {t('teamHub.payments.longTerm', { count: count('LONG_TERM') })}</span>
									{count(null) > 0 && (
										<span className="block"><b>{count(null)}</b> {t('teamHub.payments.notSet', { count: count(null) })}</span>
									)}
								</span>
								<span className="font-bold text-[color:var(--team-text)]">{t('teamHub.payments.change')}</span>
							</button>
							{overview.matches.length > 0 && (
								<Link to={tabPath(team.id, 'payments', 'view=table')} className="flex min-h-14 items-center gap-3 px-3.5 font-bold">
									<span className="flex-1">{t('teamHub.payments.table')}</span>
									<ChevronRight className="size-[18px] text-subtle-foreground" aria-hidden />
								</Link>
							)}
						</div>
						<p className="text-sm text-subtle-foreground">{t('teamHub.payments.privacy')}</p>
					</Section>
				</div>
			)}

			{sheet && (
				<PlayerLinksSheet
					players={players}
					payments
					title={t('teamHub.payments.how')}
					onPaymentType={setPaymentType}
					onClose={() => {
						setSheet(false);
						void refresh();
					}}
				/>
			)}
		</Shell>
	);
}
