import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Search, Send } from 'lucide-react';
import { gameStatisticApi } from '@/services/api';
import type { Player } from '@types';
import { positionLabel } from '@/utils/playerPositions';
import { useWorkspace } from '../workspace';
import PlayerLinksSheet from './PlayerLinksSheet';
import Shell, { headerAction, TabHeader, tabPath } from './Shell';
import { Chips, Empty, mainButton, rows } from './ui';

type SortKey = 'number' | 'name' | 'points' | 'penaltyMinutes';
type Totals = Record<string, { points: number; penaltyMinutes: number }>;

/** The roster: who is on the team, how to reach them and who still owes. */
export default function PlayersTab() {
	const { t } = useTranslation();
	const { team, players, overview, seesPayments, refresh, setPaymentType } = useWorkspace();
	const [query, setQuery] = useState('');
	const [filter, setFilter] = useState<'all' | 'owing'>('all');
	const [sort, setSort] = useState<SortKey>('number');
	const [totals, setTotals] = useState<Totals | null>(null);
	const [sheet, setSheet] = useState(false);

	const seasonId = team.season?.id;
	const byTotals = sort === 'points' || sort === 'penaltyMinutes';
	useEffect(() => {
		if (!byTotals || !seasonId || totals) return;
		let cancelled = false;
		gameStatisticApi.getScorersBySeasonAndTeam(seasonId, team.id)
			.then((res) => !cancelled && setTotals(Object.fromEntries(res.data.map((scorer) =>
				[scorer.player.id, { points: scorer.rankTotal, penaltyMinutes: scorer.penaltyMinutes ?? 0 }]))))
			.catch(() => !cancelled && setTotals({}));
		return () => { cancelled = true; };
	}, [byTotals, seasonId, team.id, totals]);

	const attendance = useMemo(() => new Map(overview?.players.map((p) => [p.id, p])), [overview]);
	const owes = (player: Player) => Object.values(attendance.get(player.id)?.matches ?? {}).filter((cell) => cell === 'OWES').length;
	const owing = seesPayments ? players.filter((player) => owes(player) > 0) : [];
	const active = owing.length > 0 ? filter : 'all';

	const visible = useMemo(() => {
		const needle = query.trim().toLocaleLowerCase();
		// Players without a number sort last rather than as number 0.
		const number = (p: Player) => p.number ?? Infinity;
		return players
			.filter((p) => !needle || p.name.toLocaleLowerCase().includes(needle) || String(p.number ?? '').includes(needle))
			.sort((a, b) => {
				if (sort === 'points' || sort === 'penaltyMinutes') {
					const difference = (totals?.[b.id]?.[sort] ?? 0) - (totals?.[a.id]?.[sort] ?? 0);
					if (difference) return difference;
				}
				if (sort === 'number' && number(a) !== number(b)) return number(a) - number(b);
				return a.name.localeCompare(b.name);
			});
	}, [players, query, sort, totals]);
	const shown = active === 'owing' ? visible.filter((player) => owes(player) > 0) : visible;

	const describe = (player: Player) => {
		const type = attendance.get(player.id)?.paymentType;
		return [
			positionLabel(t, player.position),
			seesPayments && type && t(`teamHub.payments.type.${type}`),
		].filter(Boolean).join(' · ');
	};

	return (
		<Shell
			tab="players"
			replace
			header={
				<TabHeader
					title={t('teamHub.nav.players')}
					action={
						<Link to={`/team-management/${team.id}/player/new`} className={headerAction} aria-label={t('teamManagement.pwa.addPlayer')}>
							<Plus className="size-[18px]" strokeWidth={2.5} aria-hidden />
							{t('teamManagement.pwa.add')}
						</Link>
					}
				/>
			}
		>
			{players.length === 0 ? (
				<div className="flex flex-col gap-4">
					<Empty>{t('teamHub.players.empty')}</Empty>
					<Link to={`/team-management/${team.id}/player/new`} className={mainButton}>
						<Plus className="size-5" aria-hidden />
						{t('teamManagement.pwa.addPlayer')}
					</Link>
				</div>
			) : (
				<div className="flex flex-col gap-4">
					<label className="flex h-[50px] items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 text-subtle-foreground">
						<Search className="size-5 shrink-0" aria-hidden />
						<input
							type="search"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							placeholder={t('teamHub.players.search')}
							aria-label={t('teamHub.players.search')}
							className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
						/>
					</label>

					<div className="flex items-center justify-between gap-3">
						{owing.length > 0 ? (
							<Chips
								label={t('teamHub.players.filter')}
								value={active}
								onChange={setFilter}
								options={[
									{ id: 'all', label: t('teamHub.players.all', { count: players.length }) },
									{ id: 'owing', label: t('teamHub.players.owing', { count: owing.length }) },
								]}
							/>
						) : (
							<span className="text-subtle-foreground">{t('teamManagement.pwa.playerCount', { count: players.length })}</span>
						)}
						<select
							value={sort}
							onChange={(e) => setSort(e.target.value as SortKey)}
							aria-label={t('teamHub.players.sort')}
							className="h-11 min-w-0 rounded-lg border border-slate-300 bg-card px-2 text-[14.5px] font-semibold"
						>
							<option value="number">{t('teamHub.players.byNumber')}</option>
							<option value="name">{t('teamHub.players.byName')}</option>
							{seasonId && <option value="points">{t('teamHub.players.byPoints')}</option>}
							{seasonId && <option value="penaltyMinutes">{t('teamHub.players.byPenalties')}</option>}
						</select>
					</div>

					<div className="flex items-center gap-3 rounded-xl bg-[color:var(--team-soft)] p-3.5">
						<p className="min-w-0 flex-1 text-sm leading-snug text-subtle-foreground">
							<b className="block text-[15px] text-foreground">{t('teamManagement.attendance.links.open')}</b>
							{t('teamHub.players.linksHint')}
						</p>
						<button type="button" onClick={() => setSheet(true)} className={`${mainButton} shrink-0`}>
							<Send className="size-[18px]" aria-hidden />
							{t('teamHub.players.send')}
						</button>
					</div>

					{shown.length === 0 ? (
						<Empty>{t('teamManagement.pwa.noPlayersFound')}</Empty>
					) : (
						<div className={rows}>
							{shown.map((player) => {
								const debt = seesPayments ? owes(player) : 0;
								const text = describe(player);
								return (
									<Link key={player.id} to={`/team-management/${team.id}/player/${player.id}`} className="flex min-h-[62px] items-center gap-3 px-3 py-2.5">
										<span className={`flex size-[42px] shrink-0 items-center justify-center rounded-lg text-base font-extrabold tabular-nums ${
											player.number == null
												? 'border-[1.5px] border-dashed border-slate-400 text-subtle-foreground'
												: 'bg-[color:var(--team)] text-[color:var(--team-ink)]'
										}`}>
											{player.number ?? '–'}
										</span>
										<span className="flex min-w-0 flex-1 flex-col">
											<span className="truncate text-base font-bold">{player.name}</span>
											{text && <span className="truncate text-sm text-subtle-foreground">{text}</span>}
										</span>
										{byTotals && totals && (
											<span className="shrink-0 text-sm font-bold tabular-nums">
												{t(`teamHub.players.total.${sort}`, { count: totals[player.id]?.[sort] ?? 0 })}
											</span>
										)}
										{!byTotals && debt > 0 && (
											<span className="shrink-0 rounded-lg bg-warning-soft px-2.5 py-1 text-[13px] font-bold text-warning-strong">
												{t('teamHub.players.owes', { count: debt })}
											</span>
										)}
										<ChevronRight className="size-[18px] shrink-0 text-subtle-foreground" aria-hidden />
									</Link>
								);
							})}
						</div>
					)}

					{!!overview?.matches.length && (
						<Link to={tabPath(team.id, 'payments', 'view=table')} className="flex min-h-11 items-center justify-center text-[15px] font-bold text-[color:var(--team-text)]">
							{t('teamHub.players.table')}
						</Link>
					)}
				</div>
			)}

			{sheet && (
				<PlayerLinksSheet
					players={overview?.players ?? players}
					payments={seesPayments}
					title={t('teamManagement.attendance.links.open')}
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
