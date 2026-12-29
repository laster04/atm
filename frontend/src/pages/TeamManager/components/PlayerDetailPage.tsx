import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useGoBack } from '@/hooks';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, Check, Loader2, Minus, Pencil, Send } from 'lucide-react';
import { toast } from 'sonner';
import { playerApi, gameStatisticApi, seasonApi, teamEventApi } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { opponentOf } from '../program';
import { DEFAULT_TEAM_COLOR } from '../teamColor';
import { useWorkspace } from '../workspace';
import PlayerAccountCard from './PlayerAccountCard';
import PlayerLinksSheet from './PlayerLinksSheet';
import Shell, { DetailHeader, tabPath } from './Shell';
import { card, Empty, lineButton, mainButton, PaidButton, rows, Section, softButton } from './ui';
import MovePlayerModal from '@/pages/Admin/components/players/MovePlayerModal';

import { Button } from "@components/base/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@components/base/dialog.tsx";
import { Input } from "@components/base/input.tsx";
import { Label } from "@components/base/label.tsx";
import { Textarea } from "@components/base/textarea.tsx";
import type { Player, PlayerPaymentType, PlayerPosition, PlayerGameStatistic, Season, SportType } from "@types";
import { APP_TIME_ZONE, getLocale } from '@/utils/date';
import PositionSelect from '@components/PositionSelect';
import { positionLabel, positionsForSports, teamSports } from '@/utils/playerPositions';
import { profileFor, rankColumn } from '@/utils/sportProfiles';

/** How many of the latest matches the attendance strip shows. */
const RECENT_MATCHES = 5;
const PAYMENT_TYPES: PlayerPaymentType[] = ['PER_MATCH', 'LONG_TERM'];

/** One player: what they owe, whether they come, their link, their numbers. */
export default function PlayerDetailPage() {
	const { playerId } = useParams<{ playerId: string }>();
	const { team, overview, seesPayments, setPaid, setPaymentType, refresh } = useWorkspace();
	const teamId = team.id;
	const navigate = useNavigate();
	// Back to the team screen that opened this one, not a fresh copy of it.
	const goBackToTeam = useGoBack(tabPath(teamId, 'players'));
	const { t, i18n } = useTranslation();
	const isNew = playerId === 'new';
	// The team checklist links here with ?invite=1 to open the invitation at once.
	const [searchParams] = useSearchParams();

	const [loading, setLoading] = useState(!isNew);
	const [saving, setSaving] = useState(false);
	const [player, setPlayer] = useState<Player | null>(null);
	const [statistics, setStatistics] = useState<PlayerGameStatistic[]>([]);
	const [showEditModal, setShowEditModal] = useState(false);
	const [sheet, setSheet] = useState(false);
	// Ticked here and now: they stay in place, so that a slip can be taken back.
	const [touched, setTouched] = useState<string[]>([]);
	// A season manager moves players between the teams of their leagues.
	const { isAdmin, isSeasonManager } = useAuth();
	const canMove = !isNew && (isAdmin() || isSeasonManager());
	const [moveSeasons, setMoveSeasons] = useState<Season[] | null>(null);
	const [formData, setFormData] = useState({
		name: '',
		number: '',
		position: '' as PlayerPosition | '',
		bornYear: '',
		note: '',
	});

	useEffect(() => {
		const fetchData = async () => {
			try {
				if (!isNew && playerId) {
					const [playerRes, statsRes] = await Promise.all([
						playerApi.getById(playerId),
						gameStatisticApi.getByPlayer(playerId)
					]);
					const playerData = playerRes.data;
					setPlayer(playerData);
					setStatistics(statsRes.data);
					setFormData({
						name: playerData.name || '',
						number: playerData.number?.toString() || '',
						position: playerData.position || '',
						bornYear: playerData.bornYear?.toString() || '',
						note: playerData.note || '',
					});
				}
			} catch (error) {
				toast.error(t('teamManagement.playerDetail.fetchError'));
				goBackToTeam();
			} finally {
				setLoading(false);
			}
		};
		fetchData();
	}, [teamId, playerId, isNew, t, goBackToTeam]);

	const handleSave = async () => {
		setSaving(true);
		try {
			const playerData = {
				name: formData.name,
				number: formData.number ? parseInt(formData.number) : null,
				position: formData.position || null,
				bornYear: formData.bornYear ? parseInt(formData.bornYear) : null,
				note: formData.note || null,
			};

			if (isNew) {
				await playerApi.create(teamId, playerData);
				toast.success(t('teamManagement.playerDetail.createSuccess'));
				goBackToTeam();
			} else if (playerId) {
				await playerApi.update(playerId, playerData);
				toast.success(t('teamManagement.playerDetail.saveSuccess'));
				setPlayer((await playerApi.getById(playerId)).data);
				setShowEditModal(false);
				void refresh();
			}
		} catch (error) {
			toast.error(t('teamManagement.playerDetail.saveError'));
		} finally {
			setSaving(false);
		}
	};

	const handleDelete = async () => {
		if (!playerId || isNew) return;
		if (!confirm(t('teamManagement.playerDetail.confirmDelete'))) return;

		try {
			await playerApi.delete(playerId);
			toast.success(t('teamManagement.playerDetail.deleteSuccess'));
			goBackToTeam();
		} catch (error) {
			toast.error(t('teamManagement.playerDetail.deleteError'));
		}
	};

	const openMove = async () => {
		try {
			const res = isAdmin() ? await seasonApi.getAll() : await seasonApi.getMySeasons();
			if (res.data.length === 0) toast.error(t('admin.modal.noAvailableTeams'));
			else setMoveSeasons(res.data);
		} catch {
			toast.error(t('admin.errors.movePlayer'));
		}
	};

	const handleMove = async (id: string, targetTeamId: string) => {
		try {
			await playerApi.move(id, targetTeamId);
			setMoveSeasons(null);
			toast.success(t('teamManagement.playerDetail.moved'));
			navigate(`/team-management/${targetTeamId}/player/${id}`, { replace: true });
		} catch (error) {
			const message = (error as { response?: { data?: { error?: string } } }).response?.data?.error;
			toast.error(message ?? t('admin.errors.movePlayer'));
		}
	};

	const teamSeasonIds = team.seasonTeams?.map((entry) => entry.seasonId) ?? [];
	const moveFrom = moveSeasons?.find((season) => teamSeasonIds.includes(season.id)) ?? moveSeasons?.[0];

	const positions = positionsForSports(teamSports(team));

	// Totals of the numbers the team's sport keeps, plus hockey's points column.
	const profile = profileFor(teamSports(team)[0] as SportType | undefined);
	const rank = rankColumn(profile);
	const gamesPlayed = statistics.length;
	const statTiles = [
		...profile.stats.map((key) => ({ key, value: statistics.reduce((sum, s) => sum + (s[key] || 0), 0) })),
		...(rank.key === 'rankTotal'
			? [{ key: 'rankTotal' as const, value: statistics.reduce((sum, s) => sum + profile.rankBy.reduce((line, k) => line + (s[k] || 0), 0), 0) }]
			: []),
	];

	const back = { fallback: tabPath(teamId, 'players'), backLabel: t('teamHub.nav.players') };

	if (isNew) {
		return (
			<Shell tab="players" header={<DetailHeader {...back} title={t('teamManagement.playerDetail.addPlayer')} />}>
				<form
					className={`${card} flex flex-col gap-4 p-4`}
					onSubmit={(e) => {
						e.preventDefault();
						void handleSave();
					}}
				>
				<div className="space-y-2">
					<Label htmlFor="name">{t('teamManagement.playerDetail.name')} *</Label>
					<Input
						id="name"
						value={formData.name}
						onChange={(e) => setFormData({ ...formData, name: e.target.value })}
						required
					/>
				</div>

				<div className="grid grid-cols-2 gap-4">
					<div className="space-y-2">
						<Label htmlFor="number">{t('teamManagement.playerDetail.number')}</Label>
						<Input
							id="number"
							type="number"
							min={0}
							max={99}
							value={formData.number}
							onChange={(e) => setFormData({ ...formData, number: e.target.value })}
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="bornYear">{t('teamManagement.playerDetail.bornYear')}</Label>
						<Input
							id="bornYear"
							type="number"
							min={1900}
							max={new Date().getFullYear()}
							value={formData.bornYear}
							onChange={(e) => setFormData({ ...formData, bornYear: e.target.value })}
						/>
					</div>
				</div>

				{positions.length > 0 && (
					<div className="space-y-2">
						<Label htmlFor="position">{t('teamManagement.playerDetail.position')}</Label>
						<PositionSelect
							id="position"
							value={formData.position}
							positions={positions}
							onChange={(position) => setFormData({ ...formData, position })}
						/>
					</div>
				)}

				<div className="space-y-2">
					<Label htmlFor="note">{t('teamManagement.playerDetail.note')}</Label>
					<Textarea
						id="note"
						value={formData.note}
						onChange={(e) => setFormData({ ...formData, note: e.target.value })}
						rows={3}
					/>
				</div>
					<div className="grid grid-cols-2 gap-2 pt-1">
						<button type="button" onClick={goBackToTeam} className={lineButton}>{t('common.cancel')}</button>
						<button type="submit" disabled={saving || !formData.name.trim()} className={mainButton}>
							{saving && <Loader2 className="size-[18px] animate-spin" aria-hidden />}
							{t('teamManagement.pwa.add')}
						</button>
					</div>
				</form>
			</Shell>
		);
	}

	if (!player) {
		return (
			<Shell tab="players" header={<DetailHeader {...back} title="" />}>
				<p className="py-10 text-center text-subtle-foreground">
					{loading ? t('common.loading') : t('teamManagement.playerDetail.notFound')}
				</p>
			</Shell>
		);
	}

	const attendance = overview?.players.find((p) => p.id === player.id);
	const matches = overview?.matches ?? [];
	const recent = matches.slice(-RECENT_MATCHES);
	const came = matches.filter((match) => attendance?.matches[match.id]).length;
	const debts = seesPayments
		? matches.filter((match) => attendance?.matches[match.id] === 'OWES' || touched.includes(match.id))
		: [];
	const owed = matches.filter((match) => attendance?.matches[match.id] === 'OWES').length;
	const day = (iso: string) =>
		new Date(iso).toLocaleDateString(getLocale(i18n.language), { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'numeric' });
	const matchName = (match: { title: string; gameId: string | null }) => {
		const game = team.games?.find((g) => g.id === match.gameId);
		return (game && opponentOf(game, teamId)?.name) ?? match.title;
	};

	const choosePayment = async (type: PlayerPaymentType) => {
		if (attendance?.paymentType === type) return;
		const before = attendance?.paymentType;
		setPaymentType(player.id, type);
		try {
			await teamEventApi.setPaymentType(player.id, type);
		} catch {
			if (before) setPaymentType(player.id, before);
			else void refresh();
			toast.error(t('teamManagement.attendance.links.typeError'));
		}
	};

	const headerButton = 'flex h-11 items-center gap-1.5 text-[15px] font-semibold';

	return (
		<Shell
			tab="players"
			header={
				<DetailHeader
					{...back}
					title={player.name}
					subtitle={[
						positionLabel(t, player.position),
						player.bornYear && t('teamHub.players.born', { year: player.bornYear }),
					].filter(Boolean).join(' · ')}
					mark={
						<span className="flex size-[54px] shrink-0 items-center justify-center rounded-xl bg-white text-xl font-extrabold tabular-nums text-[color:var(--team-text)] lg:bg-[color:var(--team)] lg:text-[color:var(--team-ink)]">
							{player.number ?? '–'}
						</span>
					}
					actions={
						<>
							{canMove && (
								<button type="button" onClick={() => void openMove()} className={headerButton}>
									<ArrowRightLeft className="size-[18px]" aria-hidden />
									{t('teamHub.players.move')}
								</button>
							)}
							<button type="button" onClick={() => setShowEditModal(true)} className={headerButton}>
								<Pencil className="size-[18px]" aria-hidden />
								{t('common.edit')}
							</button>
						</>
					}
				/>
			}
		>
			{moveSeasons && moveFrom && (
				<MovePlayerModal
					player={player}
					teams={[]}
					seasons={moveSeasons}
					currentSeasonId={moveFrom.id}
					onSubmit={handleMove}
					onClose={() => setMoveSeasons(null)}
				/>
			)}

			<div className="flex flex-col gap-[22px]">
				{debts.length > 0 && (
					<Section title={owed > 0 ? t('teamHub.players.owesFor', { count: owed }) : t('teamManagement.attendance.allPaid')}>
						<div className={rows}>
							{debts.map((match) => {
								const paid = attendance?.matches[match.id] === 'PAID';
								return (
									<div key={match.id} className="flex min-h-[60px] items-center gap-2.5 px-3 py-2">
										<span className="flex min-w-0 flex-1 flex-col">
											<span className="truncate font-semibold">{matchName(match)}</span>
											<span className="text-sm text-subtle-foreground">{day(match.startsAt)}</span>
										</span>
										<PaidButton
											name={`${matchName(match)}, ${day(match.startsAt)}`}
											paid={paid}
											onToggle={() => {
												setTouched((prev) => (prev.includes(match.id) ? prev : [...prev, match.id]));
												void setPaid(match.id, player.id, !paid);
											}}
										/>
									</div>
								);
							})}
						</div>
					</Section>
				)}

				{seesPayments && attendance && (
					<Section title={t('teamHub.players.howPays')}>
						<div role="group" aria-label={t('teamHub.players.howPays')} className="grid grid-cols-2 gap-1 rounded-xl bg-border p-1">
							{PAYMENT_TYPES.map((type) => {
								const selected = attendance.paymentType === type;
								return (
									<button
										key={type}
										type="button"
										aria-pressed={selected}
										onClick={() => void choosePayment(type)}
										className={`h-11 rounded-[10px] ${selected ? 'bg-card font-bold shadow-sm' : 'font-semibold text-subtle-foreground'}`}
									>
										{t(`teamManagement.attendance.paymentType.${type}`)}
									</button>
								);
							})}
						</div>
						{!attendance.paymentType && <p className="text-sm text-subtle-foreground">{t('teamHub.players.payNotSet')}</p>}
					</Section>
				)}

				<Section title={t('teamHub.players.attendance')} aside={matches.length > 0 && t('teamHub.players.cameOf', { came, count: matches.length })}>
					{recent.length > 0 ? (
						<div className={`${card} flex px-2 py-3.5`}>
							{recent.map((match) => {
								const present = !!attendance?.matches[match.id];
								return (
									<Link
										key={match.id}
										to={match.gameId ? `/team-management/${teamId}/game/${match.gameId}` : `/team-management/${teamId}/event/${match.id}`}
										aria-label={`${matchName(match)}, ${day(match.startsAt)}: ${t(`teamManagement.attendance.cell.${present ? 'CAME' : 'MISSED'}`)}`}
										className="flex flex-1 flex-col items-center gap-1.5 text-[13px] text-subtle-foreground"
									>
										<span className={`flex size-[34px] items-center justify-center rounded-full ${
											present ? 'bg-[color:var(--team)] text-[color:var(--team-ink)]' : 'border-[1.5px] border-slate-400'
										}`}>
											{present ? <Check className="size-[18px]" strokeWidth={3} aria-hidden /> : <Minus className="size-4" aria-hidden />}
										</span>
										{day(match.startsAt)}
									</Link>
								);
							})}
						</div>
					) : (
						<Empty>{t('teamManagement.attendance.noMatches')}</Empty>
					)}
					<button type="button" onClick={() => setSheet(true)} className={softButton}>
						<Send className="size-[18px]" aria-hidden />
						{t('teamHub.players.sendLink')}
					</button>
				</Section>

				<Section title={t('teamHub.players.numbers')}>
					<div className={`${card} flex px-2 py-3`}>
						{[
							{ key: 'games', value: gamesPlayed, label: t('teamHub.players.games', { count: gamesPlayed }) },
							...statTiles.map((tile) => ({ key: tile.key, value: tile.value, label: t(`teamHub.players.stat.${tile.key}`, { count: tile.value }) })),
						].map((tile) => (
							<span key={tile.key} className="flex min-w-0 flex-1 flex-col items-center px-0.5 text-center">
								<b className="text-[23px] font-extrabold leading-tight tabular-nums">{tile.value}</b>
								<span className="text-[13px] leading-tight text-subtle-foreground">{tile.label}</span>
							</span>
						))}
					</div>
				</Section>

				{player.note && (
					<Section title={t('teamManagement.playerDetail.note')}>
						<p className={`${card} whitespace-pre-line p-3.5 text-subtle-foreground`}>{player.note}</p>
					</Section>
				)}

				<Section title={t('teamManagement.playerDetail.gameHistory')}>
					{statistics.length > 0 ? (
						<div className={rows}>
					{statistics.map((stat) => {
						const game = stat.game;
						if (!game) return null;

						const isHome = game.homeTeamId === teamId;
						const myScore = isHome ? game.homeScore : game.awayScore;
						const oppScore = isHome ? game.awayScore : game.homeScore;
						const opponent = isHome ? game.awayTeam : game.homeTeam;
						const hasScore = myScore != null && oppScore != null;
						const result = !hasScore ? null
							: myScore > oppScore ? 'win'
							: myScore === oppScore ? 'draw' : 'loss';
						const tone = result === 'win' ? { bg: '#dcfce7', fg: '#166534' }
							: result === 'draw' ? { bg: '#fef3c7', fg: '#92400e' }
							: { bg: '#fee2e2', fg: '#991b1b' };
						const points = profile.stats
							.filter((key) => stat[key])
							.map((key) => `${stat[key]} ${t(`stats.short.${key}`)}`)
							.join(' · ');

						return (
							<div key={stat.id} className="flex min-h-[54px] items-center gap-3 px-3 py-2">
								<span className="w-14 shrink-0 whitespace-nowrap text-[13px] text-subtle-foreground">
									{game.date
										? new Date(game.date).toLocaleDateString(i18n.language, { timeZone: APP_TIME_ZONE,  day: 'numeric', month: 'short' })
										: '—'}
								</span>
								<span className="flex min-w-0 flex-1 flex-col gap-0.5">
									<span className="truncate font-semibold">
										{opponent?.name}
									</span>
									<span className="text-[13px] text-subtle-foreground">
										{points || t('teamManagement.playerDetail.noPoints')}
									</span>
								</span>
								{hasScore && (
									<span
										className="shrink-0 rounded-md px-2 py-0.5 text-sm font-bold tabular-nums"
										style={{ backgroundColor: tone.bg, color: tone.fg }}
									>
										{myScore}:{oppScore}
									</span>
								)}
							</div>
						);
					})}
						</div>
					) : (
						<Empty>{t('teamManagement.playerDetail.noGames')}</Empty>
					)}
				</Section>

				<PlayerAccountCard
					player={player}
					teamName={team.name}
					accent={team.primaryColor || DEFAULT_TEAM_COLOR}
					autoInvite={searchParams.get('invite') === '1'}
					onChanged={setPlayer}
				/>
			</div>

			{sheet && (
				<PlayerLinksSheet
					players={[{ id: player.id, name: player.name, number: player.number ?? null, paymentType: attendance?.paymentType }]}
					payments={false}
					title={t('teamHub.players.linkTitle')}
					onClose={() => setSheet(false)}
				/>
			)}

			{/* Edit Modal */}
			<Dialog open={showEditModal} onOpenChange={setShowEditModal}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t('teamManagement.playerDetail.editPlayer')}</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 pt-4">
						<div className="space-y-2">
							<Label htmlFor="edit-name">{t('teamManagement.playerDetail.name')} *</Label>
							<Input
								id="edit-name"
								value={formData.name}
								onChange={(e) => setFormData({ ...formData, name: e.target.value })}
								required
							/>
						</div>

						<div className="grid grid-cols-2 gap-4">
							<div className="space-y-2">
								<Label htmlFor="edit-number">{t('teamManagement.playerDetail.number')}</Label>
								<Input
									id="edit-number"
									type="number"
									min={0}
									max={99}
									value={formData.number}
									onChange={(e) => setFormData({ ...formData, number: e.target.value })}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="edit-bornYear">{t('teamManagement.playerDetail.bornYear')}</Label>
								<Input
									id="edit-bornYear"
									type="number"
									min={1900}
									max={new Date().getFullYear()}
									value={formData.bornYear}
									onChange={(e) => setFormData({ ...formData, bornYear: e.target.value })}
								/>
							</div>
						</div>

						{positions.length > 0 && (
							<div className="space-y-2">
								<Label htmlFor="edit-position">{t('teamManagement.playerDetail.position')}</Label>
								<PositionSelect
									id="edit-position"
									value={formData.position}
									positions={positions}
									onChange={(position) => setFormData({ ...formData, position })}
								/>
							</div>
						)}

						<div className="space-y-2">
							<Label htmlFor="edit-note">{t('teamManagement.playerDetail.note')}</Label>
							<Textarea
								id="edit-note"
								value={formData.note}
								onChange={(e) => setFormData({ ...formData, note: e.target.value })}
								rows={3}
							/>
						</div>

						<div className="flex gap-2 pt-2">
							<Button
								variant="destructive"
								onClick={handleDelete}
							>
								{t('common.delete')}
							</Button>
							<div className="flex-1" />
							<Button
								variant="outline"
								onClick={() => setShowEditModal(false)}
							>
								{t('common.cancel')}
							</Button>
							<Button
								onClick={handleSave}
								disabled={saving || !formData.name}
							>
								{saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
								{t('common.save')}
							</Button>
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</Shell>
	);
}
