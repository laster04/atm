import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Loader2, Minus, Plus, Save, Send } from 'lucide-react';
import { toast } from 'sonner';
import TeamCrest from '@components/public/TeamCrest';
import { useAuth } from '@/context/AuthContext';
import { gameApi, gameStatisticApi, teamEventApi } from '@/services/api';
import { AttendanceStatus, GameStatus, type Game, type ResultClaimsView, type TeamEventDetail } from '@types';
import { formatGameDateTime } from '@/utils/date';
import { formatParts, profileFor } from '@/utils/sportProfiles';
import { opponentOf, scoreFor } from '../program';
import { useWorkspace } from '../workspace';
import { AnswersSheet, ComingSection, useAnswers, WhoComes } from './Attendance';
import Lineup, { type Line } from './Lineup';
import MatchPayments from './MatchPayments';
import Shell, { DetailHeader, tabPath } from './Shell';
import { card, lineButton, mainButton, Section } from './ui';

/** Snapshot used to work out which rows actually need a request on save. */
const signature = (line: Line) => `${line.played}|${JSON.stringify(line.values)}`;

/**
 * Everything about one match in one place. Before it: who is coming and who has
 * paid. After it: the result, who played and scored, and who still owes.
 */
export default function MatchPage() {
	const { gameId = '' } = useParams<{ gameId: string }>();
	const { t, i18n } = useTranslation();
	const { isAdmin } = useAuth();
	const { team, players, overview, refresh } = useWorkspace();
	const teamId = team.id;
	const program = tabPath(teamId, 'program');

	const [game, setGame] = useState<Game | null>(null);
	const [failed, setFailed] = useState(false);
	const [event, setEvent] = useState<TeamEventDetail | null>(null);
	const [claims, setClaims] = useState<ResultClaimsView | null>(null);
	const [lines, setLines] = useState<Line[]>([]);
	const [saved, setSaved] = useState<Record<string, string>>({});
	const [first, setFirst] = useState<string[]>([]);
	/** The line-up came from the attendance and has not been saved yet. */
	const [prefilled, setPrefilled] = useState(false);
	// The final score from this team's side: ours first.
	const [score, setScore] = useState({ us: 0, them: 0 });
	const [scoreSet, setScoreSet] = useState(false);
	const [busy, setBusy] = useState(false);
	const [early, setEarly] = useState(false);
	const [editing, setEditing] = useState(false);
	const { answer } = useAnswers(event, setEvent);

	// Read once per match: the shared data is refreshed behind the page, and what
	// is being filled in must not start over because of it.
	const roster = useRef(players);
	roster.current = players;
	const admin = isAdmin();

	const loadEvent = useCallback(
		() => teamEventApi.getByGame(teamId, gameId).then((res) => res.data).catch(() => null),
		[teamId, gameId]
	);

	useEffect(() => {
		let cancelled = false;
		window.scrollTo(0, 0);
		setGame(null);
		setFailed(false);
		setEvent(null);
		setPrefilled(false);
		setEarly(false);
		Promise.all([
			gameApi.getById(gameId).then((res) => res.data),
			gameStatisticApi.getByGame(gameId).then((res) => res.data),
			loadEvent(),
			gameApi.getResultClaims(gameId).then((res) => res.data).catch(() => null),
		]).then(([nextGame, stats, nextEvent, view]) => {
			if (cancelled) return;
			if (nextGame.homeTeamId !== teamId && nextGame.awayTeamId !== teamId) {
				setFailed(true);
				return;
			}
			const fields = profileFor(nextGame.season?.league?.sportType).stats;
			const byPlayer = new Map(stats.map((stat) => [stat.playerId, stat]));
			const stored: Line[] = roster.current.map((player) => {
				const stat = byPlayer.get(player.id);
				return {
					playerId: player.id,
					name: player.name,
					number: player.number ?? null,
					played: !!stat,
					values: Object.fromEntries(fields.map((key) => [key, stat?.[key] ?? 0])),
					statId: stat?.id,
				};
			});
			setSaved(Object.fromEntries(stored.map((line) => [line.playerId, signature(line)])));

			// Nobody written down yet: start from who said they were coming.
			const came = new Set(nextEvent?.players.filter((p) => p.status === AttendanceStatus.ATTENDING).map((p) => p.id));
			const fill = hasStarted(nextGame) && !isLocked(nextGame, view, admin) && came.size > 0 && !stored.some((line) => line.played);
			const next = fill ? stored.map((line) => ({ ...line, played: came.has(line.playerId) })) : stored;
			setLines(next);
			setFirst(next.filter((line) => line.played).map((line) => line.playerId));
			setPrefilled(fill);

			// Only a team's own manager reports its result.
			const own = view?.teamIds.includes(teamId) ? view : null;
			setClaims(own);
			const home = nextGame.homeTeamId === teamId;
			const sent = own?.claims.find((claim) => claim.teamId === teamId);
			const known = sent?.homeScore != null && sent.awayScore != null
				? (home ? { us: sent.homeScore, them: sent.awayScore } : { us: sent.awayScore, them: sent.homeScore })
				: scoreFor(nextGame, teamId);
			setScore(known ?? { us: 0, them: 0 });
			setScoreSet(known != null);
			setEvent(nextEvent);
			setGame(nextGame);
		}).catch(async () => {
			// The match of a hidden season cannot be opened, its attendance can.
			const nextEvent = await loadEvent();
			if (cancelled) return;
			setEvent(nextEvent);
			setFailed(true);
		});
		return () => { cancelled = true; };
	}, [gameId, teamId, loadEvent, admin]);

	const changed = useMemo(() => lines.filter((line) => saved[line.playerId] !== signature(line)), [lines, saved]);

	const known = team.games?.some((item) => item.id === gameId);
	if (failed && !known && event) return <Navigate to={`/team-management/${teamId}/event/${event.id}`} replace />;

	const back = { fallback: program, backLabel: t('teamHub.nav.program') };
	if (!game) {
		return (
			<Shell tab="program" header={<DetailHeader {...back} title="" />}>
				<p className="py-10 text-center text-subtle-foreground">{failed ? t('teamManagement.gameStats.notFound') : t('common.loading')}</p>
			</Shell>
		);
	}

	const opponent = opponentOf(game, teamId);
	const opponentName = opponent?.name ?? t('teamManagement.pwa.unknownOpponent');
	const profile = profileFor(game.season?.league?.sportType);
	const fields = profile.stats;
	const isHome = game.homeTeamId === teamId;
	const started = hasStarted(game);
	const locked = isLocked(game, claims, admin);
	const finalScore = game.status === GameStatus.COMPLETED ? scoreFor(game, teamId) : null;
	const reloadEvent = () => void loadEvent().then(setEvent);

	const ownClaim = claims?.claims.find((claim) => claim.teamId === teamId);
	const theirClaim = claims?.claims.find((claim) => claim.teamId !== teamId);
	const canSend = claims != null && claims.block === null;
	const asHomeAway = isHome ? { homeScore: score.us, awayScore: score.them } : { homeScore: score.them, awayScore: score.us };
	const sent = !!ownClaim && ownClaim.homeScore === asHomeAway.homeScore && ownClaim.awayScore === asHomeAway.awayScore;

	const claimStatus = (() => {
		if (!claims) return '';
		if (claims.block === 'CONFIRMED') {
			if (claims.state === 'CONFIRMED_BY_ONE') return t(ownClaim ? 'resultClaim.countsYours' : 'resultClaim.countsTheirs', { team: opponentName });
			return claims.state === 'CONFIRMED' ? t('resultClaim.state.CONFIRMED') : t('resultClaim.block.CONFIRMED');
		}
		if (claims.block) return t(`resultClaim.block.${claims.block}`);
		if (!claims.state) return claims.autoConfirm ? t('teamHub.match.sendHint', { team: opponentName }) : t('resultClaim.hintManual');
		if (claims.state === 'WAITING') {
			const until = formatGameDateTime(claims.deadline, i18n.language);
			return t(`resultClaim.${ownClaim ? 'waitingThem' : 'opponentSent'}${until ? 'Until' : ''}`, { team: opponentName, until });
		}
		return t(`resultClaim.state.${claims.state}`);
	})();
	const theirReport = theirClaim?.homeScore != null && theirClaim.awayScore != null && claims?.state !== 'CONFIRMED' && claims?.state !== 'WAITING'
		? (isHome ? `${theirClaim.homeScore}:${theirClaim.awayScore}` : `${theirClaim.awayScore}:${theirClaim.homeScore}`)
		: null;

	const playing = lines.filter((line) => line.played);
	// Goals (points in basketball) of the players ticked, against the score entered.
	const goalKey = fields.find((key) => key === 'goals' || key === 'points');
	const goalSum = goalKey ? playing.reduce((sum, line) => sum + (line.values[goalKey] ?? 0), 0) : 0;
	const goalsMismatch = canSend && scoreSet && !!goalKey && playing.length > 0 && goalSum !== score.us;

	const change = (playerId: string, changes: Partial<Line>) =>
		setLines((prev) => prev.map((line) => {
			if (line.playerId !== playerId) return line;
			// Unticking a player clears their numbers so the row reads honestly.
			if (changes.played === false) return { ...line, played: false, values: Object.fromEntries(fields.map((key) => [key, 0])) };
			return { ...line, ...changes };
		}));

	/** Saves the changed rows; true when there was nothing to save or all of it saved. */
	const saveLines = async (): Promise<boolean> => {
		if (changed.length === 0) return true;
		try {
			for (const line of changed) {
				if (line.played && line.statId) await gameStatisticApi.update(line.statId, line.values);
				else if (line.played) await gameStatisticApi.create(gameId, { playerId: line.playerId, ...line.values });
				else if (line.statId) await gameStatisticApi.delete(line.statId);
			}
			return true;
		} catch {
			toast.error(t('teamManagement.gameStats.saveError'));
			return false;
		} finally {
			// Also after a failure: some rows may be in already, and saving again
			// must not try to create them twice.
			const stored = await gameStatisticApi.getByGame(gameId).then((res) => res.data).catch(() => null);
			if (stored) {
				const byPlayer = new Map(stored.map((stat) => [stat.playerId, stat]));
				setLines((prev) => prev.map((line) => ({ ...line, statId: byPlayer.get(line.playerId)?.id })));
				setSaved(Object.fromEntries(roster.current.map((player) => {
					const stat = byPlayer.get(player.id);
					const line = { played: !!stat, values: Object.fromEntries(fields.map((key) => [key, stat?.[key] ?? 0])) };
					return [player.id, signature(line as Line)];
				})));
				setPrefilled(false);
			}
		}
	};

	const save = async () => {
		setBusy(true);
		if (await saveLines()) toast.success(t('teamHub.match.lineupSaved'));
		setBusy(false);
	};

	// The players' numbers go in first: once both scores match, the match is
	// confirmed and its sheet closes with it.
	const send = async () => {
		setBusy(true);
		try {
			if (!(await saveLines())) return;
			const { data } = await gameApi.submitResultClaim(gameId, teamId, asHomeAway);
			setClaims(data);
			if (data.outcome === 'CONFIRMED') {
				setGame((await gameApi.getById(gameId)).data);
				toast.success(t('resultClaim.state.CONFIRMED'));
			} else {
				toast.success(t('resultClaim.sent'));
			}
			void refresh();
		} catch {
			toast.error(t('resultClaim.sendError'));
		} finally {
			setBusy(false);
		}
	};

	const statusOf = (playerId: string) => event?.players.find((p) => p.id === playerId);
	const notInAttendance = event ? playing.filter((line) => statusOf(line.playerId)?.status !== AttendanceStatus.ATTENDING) : [];
	const addToAttendance = async () => {
		for (const line of notInAttendance) {
			const player = statusOf(line.playerId);
			if (player && !(await answer(player, AttendanceStatus.ATTENDING))) break;
		}
		reloadEvent();
	};

	// A team that never set how anyone pays is not asked about it on every match.
	const usesPayments = !!overview?.payments && overview.players.some((p) => p.paymentType || Object.values(p.matches).some((cell) => cell !== 'CAME'));
	const payments = !!event?.payments && usesPayments;

	let step = 0;
	const numbered = (title: string) => (started ? `${++step}. ${title}` : title);

	const scoreSide = (name: string, side: 'us' | 'them') => (
		<div className="flex min-w-0 flex-1 flex-col items-center gap-2">
			<span className="line-clamp-2 text-center text-[15.5px] font-bold leading-tight">{name}</span>
			<output className={`text-[56px] font-extrabold leading-none tabular-nums ${side === 'us' ? 'text-[color:var(--team-text)]' : ''}`}>
				{canSend ? score[side] : finalScore?.[side]}
			</output>
			{canSend && (
				<span className="flex gap-2">
					{([-1, 1] as const).map((delta) => (
						<button
							key={delta}
							type="button"
							aria-label={t(delta < 0 ? 'teamHub.match.less' : 'teamHub.match.more', { what: name })}
							disabled={delta < 0 && score[side] === 0}
							onClick={() => {
								setScore((prev) => ({ ...prev, [side]: Math.max(0, prev[side] + delta) }));
								setScoreSet(true);
							}}
							className="flex size-12 items-center justify-center rounded-lg border border-slate-300 bg-card disabled:opacity-40"
						>
							{delta < 0 ? <Minus className="size-[22px]" strokeWidth={2.4} aria-hidden /> : <Plus className="size-[22px]" strokeWidth={2.4} aria-hidden />}
						</button>
					))}
				</span>
			)}
		</div>
	);

	const parts = formatParts(game.periodScores?.map((part) => (isHome ? part : { home: part.away, away: part.home })), profile);

	const resultSection = started && (
		<Section title={numbered(t('teamHub.match.howItEnded'))}>
			<div className={`${card} flex flex-col gap-3 p-4`}>
				{canSend || finalScore ? (
					<div className="flex items-start gap-2">
						{scoreSide(team.name, 'us')}
						<span className="self-center text-3xl font-extrabold text-subtle-foreground" aria-hidden>:</span>
						{scoreSide(opponentName, 'them')}
					</div>
				) : (
					<p className="text-center font-semibold">{t('teamHub.match.noResult')}</p>
				)}
				{canSend && !scoreSet && (
					<button type="button" onClick={() => setScoreSet(true)} className="h-11 self-center px-3 text-[15px] font-bold text-[color:var(--team-text)]">
						{t('teamHub.match.nilNil')}
					</button>
				)}
				{finalScore && parts && !canSend && <p className="text-center tabular-nums text-subtle-foreground">{parts}</p>}
				{/* Who writes the result down matters only until it is there. */}
				{!canSend && claimStatus && !(finalScore && claims?.block === 'SPORT') && <p className="text-center text-sm text-subtle-foreground">{claimStatus}</p>}
			</div>
		</Section>
	);

	const lineupSection = (started || early) && (
		<Section title={numbered(t(!started ? 'teamHub.match.whoPlays' : fields.includes('goals') ? 'teamHub.match.whoScored' : 'teamHub.match.whoPlayed'))} aside={playing.length > 0 && t('teamManagement.pwa.playerCount', { count: playing.length })}>
			{lines.length === 0 ? (
				<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamManagement.gameStats.noPlayers')}</p>
			) : locked ? (
				<>
					{playing.length === 0
						? <p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamHub.match.noLineup')}</p>
						: <Lineup lines={lines} fields={fields} first={first} locked onChange={change} />}
					<p className="text-sm text-subtle-foreground">
						{game.eventsAuthoritative ? t('teamHub.match.lockedByReport') : t('teamHub.match.locked')}
					</p>
				</>
			) : (
				<>
					<p className="text-sm text-subtle-foreground">
						{[prefilled && t('teamHub.match.prefilled'), t(fields.length > 0 ? 'teamHub.match.tapPlayer' : 'teamHub.match.tickPlayers')].filter(Boolean).join(' ')}
					</p>
					<Lineup lines={lines} fields={fields} first={first} locked={false} onChange={change} />
				</>
			)}
		</Section>
	);

	const attendanceNote = started && event && (
		<>
			{notInAttendance.length > 0 && !locked && (
				<div className={`${card} flex flex-col gap-3 p-3.5`}>
					<p>{t('teamHub.match.notInAttendance', { count: notInAttendance.length, names: notInAttendance.map((line) => line.name).join(', ') })}</p>
					<button type="button" onClick={() => void addToAttendance()} className={lineButton}>{t('teamHub.match.addToAttendance')}</button>
				</div>
			)}
			<button type="button" onClick={() => setEditing(true)} className={lineButton}>{t('teamHub.match.editAttendance')}</button>
		</>
	);

	const saveButton = (label: string, className: string) => (
		<button type="button" disabled={busy || changed.length === 0} onClick={() => void save()} className={className}>
			{busy ? <Loader2 className="size-[19px] animate-spin" aria-hidden /> : <Save className="size-[19px]" aria-hidden />}
			{label}
		</button>
	);

	const footer = canSend && started ? (
		<div className="flex flex-col gap-2">
			{goalsMismatch && (
				<p className="flex items-start gap-1.5 text-sm leading-snug text-warning-strong">
					<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
					{t('resultClaim.goalsMismatch', { sum: goalSum, score: score.us })}
				</p>
			)}
			{sent ? changed.length > 0 && saveButton(t('teamHub.match.saveLineup'), mainButton) : (
				<button type="button" disabled={busy || !scoreSet} onClick={() => void send()} className={`${mainButton} min-h-[54px] text-[17px]`}>
					{busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}
					{!scoreSet
						? t('teamHub.match.enterScore')
						: t(ownClaim ? 'teamHub.match.resend' : 'teamHub.match.send', { score: `${score.us}:${score.them}` })}
				</button>
			)}
			<p className="text-center text-sm leading-snug text-subtle-foreground">
				{claimStatus}
				{theirReport && <b className="block text-foreground">{t('resultClaim.theirScore', { team: opponentName, score: theirReport })}</b>}
			</p>
			{!sent && changed.length > 0 && !prefilled && (
				<button type="button" disabled={busy} onClick={() => void save()} className="h-11 text-[15px] font-bold text-[color:var(--team-text)] disabled:opacity-60">
					{t('teamHub.match.saveOnly')}
				</button>
			)}
		</div>
	) : (started || early) && !locked && lines.length > 0 && (changed.length > 0 || early) ? (
		saveButton(t('teamHub.match.saveLineup'), `${mainButton} w-full`)
	) : undefined;

	return (
		<Shell
			tab="program"
			footer={footer}
			header={
				<DetailHeader
					{...back}
					title={`${team.name} – ${opponentName}`}
					subtitle={[t(isHome ? 'teamHub.program.homeMatch' : 'teamHub.program.awayMatch'), formatGameDateTime(game.date, i18n.language) ?? t('teamHub.program.noDate'), event?.location ?? game.location].filter(Boolean).join(' · ')}
					mark={<TeamCrest team={{ name: opponentName, logo: opponent?.logo, primaryColor: opponent?.primaryColor }} size={44} />}
				/>
			}
		>
			<div className="flex flex-col gap-[22px]">
				{(game.status === GameStatus.POSTPONED || game.status === GameStatus.CANCELLED) && (
					<p className="rounded-xl bg-warning-soft p-3.5 font-semibold text-warning-strong">
						{t(`admin.tabs.game.status.${game.status}`)}
						{game.status === GameStatus.POSTPONED && `, ${t('teamManagement.pwa.newDateTbd')}`}
					</p>
				)}

				{started ? (
					<>
						{resultSection}
						{lineupSection}
						{payments && event ? (
							<>
								<MatchPayments title={numbered(t('teamHub.payments.whoOwes'))} event={event} past setEvent={setEvent} reload={reloadEvent} />
								{attendanceNote}
							</>
						) : event && (
							<>
								<Section title={numbered(t('teamManagement.attendance.whoCame'))}><WhoComes event={event} past /></Section>
								{attendanceNote}
							</>
						)}
					</>
				) : (
					<>
						{event ? (
							<>
								<ComingSection event={event} setEvent={setEvent} reload={reloadEvent} />
								{payments && <MatchPayments title={t('teamHub.payments.forMatch')} event={event} past={false} setEvent={setEvent} reload={reloadEvent} />}
							</>
						) : !game.date && (
							<p className={`${card} px-3.5 py-4 text-subtle-foreground`}>{t('teamHub.match.undated')}</p>
						)}
						{early ? lineupSection : game.status === GameStatus.SCHEDULED && (
							<Section title={t('teamHub.match.resultLater')}>
								<div className="flex flex-col gap-1 rounded-xl border-[1.5px] border-dashed border-slate-400 p-4 text-subtle-foreground">
									{/* Not every sport or viewer sends the score from here. */}
									<p>{t(claims && claims.block !== 'SPORT' ? 'teamHub.match.resultLaterHint' : 'teamHub.match.resultLaterRead')}</p>
									{!locked && game.date && lines.length > 0 && (
										<button type="button" onClick={() => setEarly(true)} className="h-11 self-start text-[15px] font-bold text-[color:var(--team-text)]">
											{t('teamHub.match.lineupNow')}
										</button>
									)}
								</div>
							</Section>
						)}
					</>
				)}
			</div>

			{editing && event && (
				<AnswersSheet
					event={event}
					title={t('teamManagement.attendance.whoCame')}
					onAnswer={(player, status) => void answer(player, status)}
					onClose={() => { setEditing(false); reloadEvent(); }}
				/>
			)}
		</Shell>
	);
}

/** Under way or played, as opposed to still ahead, postponed or called off. */
function hasStarted(game: Game): boolean {
	if (game.status === GameStatus.COMPLETED || game.status === GameStatus.IN_PROGRESS) return true;
	return game.status === GameStatus.SCHEDULED && game.date != null && new Date(game.date).getTime() <= Date.now();
}

/** Confirmed and archived matches are closed; a kept match report owns its numbers. */
function isLocked(game: Game, claims: ResultClaimsView | null, admin: boolean): boolean {
	return (!!game.confirmedAt && !admin) || !!game.eventsAuthoritative || claims?.block === 'ARCHIVED' || !!game.season?.archivedAt;
}
