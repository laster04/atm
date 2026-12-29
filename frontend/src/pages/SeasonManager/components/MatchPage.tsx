import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, BarChart3, CalendarDays, CalendarX2, Check, ClipboardList, Loader2, Minus, Pencil, Plus, Rows3, Unlock } from 'lucide-react';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { gameApi } from '@/services/api';
import { GameStatus, type Game } from '@types';
import TeamCrest from '@components/public/TeamCrest';
import PartScoresEditor, { initialParts, toPartScores, type PartDraft } from '@/components/PartScoresEditor';
import { card, DayTile, IconRow, lineButton, mainButton, rows, Section, softButton } from '@/components/manager/ui';
import { useGoBack } from '@/hooks';
import ConfirmDialog from '@/pages/Admin/components/list/ConfirmDialog';
import { formatDateShort, formatGameDateTime, formatGameTime } from '@/utils/date';
import { formatParts, partsWon, profileFor } from '@/utils/sportProfiles';
import { hasStarted, isPlayed, teamsAgree, teamsReport } from '../seasonGames';
import { useSeason } from '../workspace';
import { useGameText } from './gameText';
import MatchReportSheet from './MatchReportSheet';
import ScorerLinkCard from './ScorerLinkCard';
import Shell, { tabPath } from './Shell';
import WhenWhere from './WhenWhere';

/** Everything about one game in one place: its date, its result and who settles it. */
export default function MatchPage() {
	const { gameId = '' } = useParams<{ gameId: string }>();
	const { t } = useTranslation();
	const { season, games } = useSeason();
	const game = games.find((item) => item.id === gameId);
	const goBack = useGoBack(tabPath(season.id, 'games'));

	if (!game) {
		return (
			<Shell tab="games" header={<BackRow onBack={goBack} />}>
				<p className="py-10 text-center text-subtle-foreground">{t('teamManagement.gameStats.notFound')}</p>
			</Shell>
		);
	}
	// What is typed belongs to one game.
	return <Match key={game.id} game={game} onBack={goBack} />;
}

function BackRow({ onBack }: { onBack: () => void }) {
	const { t } = useTranslation();
	return (
		<button type="button" onClick={onBack} className="-ml-1.5 mt-1.5 flex h-11 items-center gap-1.5 text-[15px] font-semibold">
			<ArrowLeft className="size-5" aria-hidden />
			{t('seasonHub.nav.games')}
		</button>
	);
}

type Score = { home: number; away: number };
type Panel = 'date' | 'parts' | 'callOff';

function Match({ game, onBack }: { game: Game; onBack: () => void }) {
	const { t, i18n } = useTranslation();
	const { season, teams, claims, archived, applyGames } = useSeason();
	const text = useGameText();
	const sport = season.league?.sportType;
	const profile = profileFor(sport);
	const setFormat = season.scoring?.setFormat;
	const playoff = game.playoffSeriesId != null;

	// What is being entered; until something is, the page shows what is stored.
	const [typed, setTyped] = useState<Score | null>(null);
	const [typedParts, setTypedParts] = useState<PartDraft[] | null>(null);
	const [early, setEarly] = useState(false);
	const [panel, setPanel] = useState<Panel | null>(null);
	const [dialog, setDialog] = useState<'cancel' | 'reopen' | null>(null);
	const [report, setReport] = useState(false);
	const [busy, setBusy] = useState(false);

	const confirmed = game.confirmedAt != null;
	// The match report owns the score of a game it was kept for.
	const derived = game.eventsAuthoritative === true;
	const postponed = game.status === GameStatus.POSTPONED;
	const cancelled = game.status === GameStatus.CANCELLED;
	const live = game.status === GameStatus.IN_PROGRESS;
	const unpaid = season.plan === 'UNPAID';
	const reported = claims[game.id];
	const entering = !archived && !confirmed && !postponed && !cancelled && (early || live || isPlayed(game) || hasStarted(game) || !!reported);
	const editable = entering && !derived;

	const parts = typedParts ?? initialParts(game.periodScores, profile, setFormat, playoff);
	const entered = toPartScores(parts);
	// Nothing is filled in for the manager: only a score already on the game, or one both teams agree on.
	const stored: Score | null = game.homeScore != null && game.awayScore != null
		? { home: game.homeScore, away: game.awayScore }
		: null;
	const agreed: Score | null = teamsAgree(reported)
		? { home: reported.claims[0].homeScore, away: reported.claims[0].awayScore }
		: null;
	// Volleyball: the result is the sets won, so it is shown, not typed.
	const score: Score | null = profile.scoreIsPartsWon && !derived
		? (entered && partsWon(entered))
		: typed ?? stored ?? agreed;
	const needsWinner = playoff && score != null && score.home === score.away;

	const failed = (err: unknown, fallback: string) =>
		toast.error((err as AxiosError<{ error: string }>).response?.data?.error || fallback);

	const setStatus = async (status: GameStatus, done: string) => {
		setBusy(true);
		try {
			const res = await gameApi.update(game.id, { status });
			applyGames([res.data]);
			setPanel(null);
			toast.success(done);
		} catch (err) {
			failed(err, t('seasonManagement.result.saveError'));
		} finally {
			setBusy(false);
		}
	};

	const save = async (status: GameStatus.COMPLETED | GameStatus.IN_PROGRESS) => {
		if (!score) return;
		const confirm = status === GameStatus.COMPLETED && !unpaid;
		setBusy(true);
		try {
			const res = await gameApi.update(game.id, derived
				? { status, confirm }
				: { homeScore: score.home, awayScore: score.away, periodScores: entered, status, confirm });
			applyGames([res.data]);
			setTyped(null);
			setTypedParts(null);
			toast.success(t(confirm ? 'seasonHub.match.confirmedToast' : 'seasonHub.match.savedToast', { score: `${score.home}:${score.away}` }));
			// The manager came to settle this one; the rest wait where they came from.
			if (status === GameStatus.COMPLETED) onBack();
		} catch (err) {
			failed(err, t('seasonManagement.result.saveError'));
		} finally {
			setBusy(false);
		}
	};

	const reopen = async (reason: string) => {
		try {
			const res = await gameApi.reopen(game.id, reason);
			applyGames([res.data]);
		} catch (err) {
			failed(err, t('seasonManagement.report.reopenError'));
			throw err;
		}
	};

	const toggle = (id: Panel) => setPanel((open) => (open === id ? null : id));

	const headerSide = (team: Game['homeTeam']) => (
		<span className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center text-[17px] font-extrabold leading-tight">
			{team && <span className="rounded-2xl bg-white p-[3px]"><TeamCrest team={team} size={50} /></span>}
			{team?.name}
		</span>
	);
	const middle = (confirmed || live) && stored
		? `${stored.home}:${stored.away}`
		: game.date && !postponed && !hasStarted(game) ? formatGameTime(game.date, i18n.language) : '–';
	const day = postponed ? t('seasonHub.games.postponed') : game.date ? formatDateShort(game.date, i18n.language) : t('seasonHub.games.noDate');
	const header = (
		<div className="flex flex-col gap-1.5 pb-[18px]">
			<BackRow onBack={onBack} />
			<h1 className="flex items-center gap-2">
				{headerSide(game.homeTeam)}
				<span className={`shrink-0 font-extrabold tabular-nums ${confirmed || live ? 'text-[34px]' : 'text-[15px] font-semibold'}`}>{middle}</span>
				{headerSide(game.awayTeam)}
			</h1>
			<p className="text-center text-[14.5px]">
				{[
					text.round({ round: game.round ?? null, stage: game.playoffSeries?.round }),
					day,
					game.date && !postponed && hasStarted(game) && formatGameTime(game.date, i18n.language),
					game.location,
				].filter(Boolean).join(' · ')}
			</p>
		</div>
	);

	const claimOf = (teamId: string) => reported?.claims.find((claim) => claim.teamId === teamId);
	const teamClaims = entering && !profile.scoreIsPartsWon && reported && reported.claims.length > 0 && (
		<Section title={t(`seasonHub.match.claims.${reported.state === 'WAITING' ? 'one' : reported.state === 'DISAGREE' ? 'different' : 'same'}`)}>
			{!derived && <p className="text-sm text-subtle-foreground">{t('seasonHub.match.pickClaim')}</p>}
			{reported.deadline && <p className="text-sm text-subtle-foreground">{t('seasonHub.match.claims.counts', { until: formatGameDateTime(reported.deadline, i18n.language) })}</p>}
			{reported.state === 'CONFLICTS_WITH_GAME' && <p className="text-sm text-subtle-foreground">{t('seasonHub.match.conflict')}</p>}
			{[game.homeTeam, game.awayTeam].map((team) => {
				const claim = team && claimOf(team.id);
				if (!team || !claim) return null;
				const chosen = score?.home === claim.homeScore && score.away === claim.awayScore;
				return (
					<button
						key={team.id}
						type="button"
						aria-pressed={chosen}
						disabled={derived}
						onClick={() => setTyped({ home: claim.homeScore, away: claim.awayScore })}
						className={`flex min-h-16 w-full items-center gap-3 rounded-xl border-2 py-2 pl-2.5 pr-3.5 text-left ${
							chosen ? 'border-[color:var(--team-text)] bg-[color:var(--team-soft)]' : 'border-slate-300 bg-card'
						}`}
					>
						<TeamCrest team={team} size={38} />
						<span className="min-w-0 flex-1 text-[15.5px]">{t('seasonHub.match.accordingTo', { team: team.name })}</span>
						{chosen && <Check className="size-5 shrink-0 text-[color:var(--team-text)]" aria-hidden />}
						<span className="shrink-0 text-2xl font-extrabold tabular-nums">{claim.homeScore}:{claim.awayScore}</span>
					</button>
				);
			})}
		</Section>
	);

	const step = (side: keyof Score, delta: 1 | -1) => setTyped({
		home: score?.home ?? 0,
		away: score?.away ?? 0,
		[side]: Math.max(0, (score?.[side] ?? 0) + delta),
	});
	const stepper = editable && !profile.scoreIsPartsWon;
	const scoreSide = (name: string | undefined, side: keyof Score) => (
		<div className="flex min-w-0 flex-1 flex-col items-center gap-2">
			<span className="text-center text-[15.5px] leading-tight">
				<b>{name}</b>
				<span className="block text-sm text-subtle-foreground">{t(`seasonManagement.result.${side}`)}</span>
			</span>
			<output className="text-[56px] font-extrabold leading-none tabular-nums">{score?.[side] ?? '–'}</output>
			{stepper && (
				<span className="flex gap-2">
					{([-1, 1] as const).map((delta) => (
						<button
							key={delta}
							type="button"
							aria-label={t(delta < 0 ? 'teamHub.match.less' : 'teamHub.match.more', { what: name })}
							disabled={delta < 0 && score?.[side] === 0}
							onClick={() => step(side, delta)}
							className="flex size-12 items-center justify-center rounded-lg border border-slate-300 bg-card disabled:opacity-40"
						>
							{delta < 0 ? <Minus className="size-[22px]" strokeWidth={2.4} aria-hidden /> : <Plus className="size-[22px]" strokeWidth={2.4} aria-hidden />}
						</button>
					))}
				</span>
			)}
		</div>
	);

	const partsEditor = (
		<PartScoresEditor profile={profile} rows={parts} onChange={setTypedParts} readOnly={!editable} setFormat={setFormat} playoff={playoff} />
	);

	const resultSection = (entering || confirmed) && (
		<Section title={t('seasonHub.match.finalScore')}>
			<div className={`${card} flex flex-col gap-3 px-3 py-4`}>
				<div className="flex items-end gap-2">
					{scoreSide(game.homeTeam?.name, 'home')}
					<span className={`text-3xl font-extrabold text-subtle-foreground ${stepper ? 'pb-[66px]' : 'pb-2.5'}`} aria-hidden>:</span>
					{scoreSide(game.awayTeam?.name, 'away')}
				</div>
				{derived && !confirmed && <p className="text-center text-sm text-subtle-foreground">{t('seasonManagement.result.derivedNote')}</p>}
				{confirmed && <p className="text-center text-sm text-subtle-foreground">{t(playoff ? 'seasonHub.match.confirmedPlayoff' : 'seasonHub.match.confirmed')}</p>}
				{confirmed && !archived && (
					<button type="button" onClick={() => setDialog('reopen')} className={lineButton}>
						<Unlock className="size-[19px]" aria-hidden />
						{t('seasonHub.match.correct')}
					</button>
				)}
			</div>
			{profile.scoreIsPartsWon && (editable || game.periodScores) && (
				<>
					{editable && <p className="text-sm text-subtle-foreground">{t('sports.parts.setsDecide')}</p>}
					{partsEditor}
				</>
			)}
		</Section>
	);

	const partsTitle = t(`seasonHub.match.parts.${profile.parts.kind}`);
	const whenRow = !confirmed && !archived && (
		<IconRow
			icon={CalendarDays}
			title={t('seasonHub.match.whenWhere')}
			text={[day, game.date && formatGameTime(game.date, i18n.language), game.location].filter(Boolean).join(' · ')}
			expanded={panel === 'date'}
			onClick={() => toggle('date')}
		/>
	);
	const details = (entering || confirmed) && (
		<Section title={t('seasonHub.match.details')} aside={entering && t('seasonManagement.result.optional')}>
			<div className={rows}>
				{!profile.scoreIsPartsWon && (
					<>
						<IconRow
							icon={Rows3}
							title={partsTitle}
							text={formatParts(entered, profile) || t('seasonHub.match.partsEmpty')}
							expanded={panel === 'parts'}
							onClick={confirmed && !entered ? undefined : () => toggle('parts')}
						/>
						{panel === 'parts' && <div className="p-3">{partsEditor}</div>}
					</>
				)}
				{profile.events.length > 0 && (
					<IconRow
						icon={ClipboardList}
						title={t('seasonManagement.report.title')}
						text={t(`seasonHub.match.report.${profile.events.includes('PENALTY') ? 'penalties' : profile.events.includes('CARD') ? 'cards' : 'goals'}`)}
						onClick={() => setReport(true)}
					/>
				)}
				<IconRow
					icon={BarChart3}
					title={t('seasonHub.match.players')}
					text={t('seasonHub.match.playersHint')}
					to={`/team-management/game-statistic/${game.id}`}
				/>
				{whenRow}
				{panel === 'date' && <WhenWhere game={game} onDone={() => setPanel(null)} />}
			</div>
		</Section>
	);

	// Two managers have to be there to agree on a score.
	const reporting = teamsReport(sport)
		? [game.homeTeamId, game.awayTeamId].flatMap((id) => teams.find((team) => team.id === id && team.managerId) ?? [])
		: [];
	const autoConfirm = season.autoConfirmAgreed !== false;
	const afterwards = reporting.length === 2
		? [
			t('seasonHub.match.after.send'),
			t(autoConfirm ? 'seasonHub.match.after.agree' : 'seasonHub.match.after.agreeManual'),
			...(autoConfirm ? [t('seasonHub.match.after.alone')] : []),
			t('seasonHub.match.after.disagree'),
		]
		: [
			t('seasonHub.match.after.enter'),
			...(autoConfirm && reporting.length === 1 ? [t('seasonHub.match.after.enterOrOne', { team: reporting[0].name })] : []),
			t('seasonHub.match.after.table'),
		];

	const callOff = !archived && !confirmed && !cancelled && (
		<div className={rows}>
			<IconRow
				icon={CalendarX2}
				title={t(hasStarted(game) ? 'seasonHub.match.notPlayed' : 'seasonHub.match.willNotPlay')}
				text={t(postponed ? 'seasonHub.match.cancel' : 'seasonHub.match.callOffHint')}
				expanded={panel === 'callOff'}
				onClick={() => toggle('callOff')}
			/>
			{panel === 'callOff' && (
				<div className="flex flex-col gap-2.5 p-3.5">
					{!postponed && (
						<>
							<p className="text-sm text-subtle-foreground">{t('seasonHub.match.postponeHint')}</p>
							<button type="button" disabled={busy} onClick={() => void setStatus(GameStatus.POSTPONED, t('seasonHub.match.postponedToast'))} className={softButton}>
								{t('seasonHub.match.postpone')}
							</button>
						</>
					)}
					<button type="button" disabled={busy} onClick={() => setDialog('cancel')} className={`${lineButton} !text-destructive-strong`}>
						{t('seasonHub.match.cancel')}
					</button>
				</div>
			)}
		</div>
	);

	const pickHint = profile.scoreIsPartsWon ? 'enterSets' : reported?.claims.length ? 'pickScore' : 'enterScore';
	const footer = entering && (
		<div className="flex flex-col gap-2">
			<button type="button" disabled={busy || !score || needsWinner} onClick={() => void save(GameStatus.COMPLETED)} className={`${mainButton} min-h-[54px] text-[17px]`}>
				{busy && <Loader2 className="size-5 animate-spin" aria-hidden />}
				{!score
					? t(`seasonHub.match.${pickHint}`)
					: needsWinner
						? t('seasonHub.match.needsWinner')
						: t(unpaid ? 'seasonHub.match.saveScore' : 'seasonHub.match.confirmScore', { score: `${score.home}:${score.away}` })}
			</button>
			<p className="text-center text-sm leading-snug text-subtle-foreground">
				{t(needsWinner ? 'resultClaim.state.NEEDS_WINNER' : unpaid ? 'seasonHub.match.unpaidNote' : playoff ? 'seasonHub.match.confirmNotePlayoff' : 'seasonHub.match.confirmNote')}
			</p>
			{score && !derived && !isPlayed(game) && (
				<button type="button" disabled={busy} onClick={() => void save(GameStatus.IN_PROGRESS)} className="h-11 text-[15px] font-bold text-[color:var(--team-text)]">
					{t('seasonHub.match.stillPlaying')}
				</button>
			)}
		</div>
	);

	return (
		<Shell tab="games" header={header} footer={footer || undefined}>
			<div className="flex flex-col gap-[22px]">
				{(postponed || cancelled) && (
					<div className="flex flex-col gap-3 rounded-xl bg-warning-soft p-3.5 text-warning-strong">
						<p className="font-semibold">{t(postponed ? 'seasonHub.match.isPostponed' : 'seasonHub.match.isCancelled')}</p>
						{cancelled && !archived && (
							<button type="button" disabled={busy} onClick={() => void setStatus(GameStatus.SCHEDULED, t('seasonHub.match.restored'))} className={lineButton}>
								{t('seasonHub.match.restore')}
							</button>
						)}
					</div>
				)}

				{entering || confirmed ? (
					<>
						{teamClaims}
						{resultSection}
						{details}
						{profile.events.length > 0 && !confirmed && <ScorerLinkCard game={game} />}
						{callOff}
					</>
				) : !cancelled && (
					<>
						<Section title={t('seasonHub.match.whenWhere')}>
							<div className={card}>
								{panel === 'date' ? <WhenWhere game={game} onDone={() => setPanel(null)} /> : (
									<div className="flex items-center gap-3 p-3.5">
										<DayTile date={postponed ? null : game.date ?? null} tone="accent" />
										<span className="flex min-w-0 flex-1 flex-col">
											<b>{[day, !postponed && game.date && formatGameTime(game.date, i18n.language)].filter(Boolean).join(', ')}</b>
											<span className="text-sm text-subtle-foreground">{game.location || t('seasonHub.match.noPlace')}</span>
										</span>
										{!archived && (
											<button type="button" onClick={() => setPanel('date')} className={`${lineButton} shrink-0`}>
												<Pencil className="size-4" aria-hidden />
												{t(game.date && !postponed ? 'seasonManagement.visibility.change' : 'seasonHub.actions.set')}
											</button>
										)}
									</div>
								)}
							</div>
						</Section>
						{!postponed && !archived && profile.events.length > 0 && game.date && <ScorerLinkCard game={game} />}
						{!postponed && !archived && (
							<Section title={t('seasonHub.match.after.title')}>
								<ol className={`${card} flex flex-col gap-3 px-3.5 py-4`}>
									{afterwards.map((line, index) => (
										<li key={line} className="flex gap-3">
											<span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[color:var(--team)] text-sm font-bold text-[color:var(--team-ink)]" aria-hidden>{index + 1}</span>
											<span className="min-w-0 flex-1 pt-0.5">{line}</span>
										</li>
									))}
								</ol>
							</Section>
						)}
						<div className="flex flex-col gap-2.5">
							{!postponed && !archived && game.date && (
								<button type="button" onClick={() => setEarly(true)} className={lineButton}>
									<ClipboardList className="size-[19px]" aria-hidden />
									{t('seasonHub.quick.result')}
								</button>
							)}
							{callOff}
						</div>
					</>
				)}
			</div>

			{dialog === 'cancel' && (
				<ConfirmDialog
					title={t('seasonHub.match.cancelTitle')}
					description={t('seasonHub.match.cancelText')}
					confirmLabel={t('seasonHub.match.cancel')}
					tone="danger"
					onConfirm={() => setStatus(GameStatus.CANCELLED, t('seasonHub.match.isCancelled'))}
					onClose={() => setDialog(null)}
				/>
			)}
			{dialog === 'reopen' && (
				<ConfirmDialog
					title={t('seasonHub.match.correct')}
					description={t('seasonHub.match.correctText')}
					confirmLabel={t('seasonManagement.report.reopen')}
					reason="required"
					onConfirm={reopen}
					onClose={() => setDialog(null)}
				/>
			)}
			{report && (
				<MatchReportSheet
					game={game}
					sport={sport}
					onClose={() => setReport(false)}
					// The report derives the score server-side, so the game is re-read
					// rather than patched from what was typed.
					onChanged={() => void gameApi.getById(game.id).then((res) => applyGames([res.data]))}
					// Confirming or reopening returns the game itself.
					onGameChanged={(updated) => applyGames([updated])}
				/>
			)}
		</Shell>
	);
}
