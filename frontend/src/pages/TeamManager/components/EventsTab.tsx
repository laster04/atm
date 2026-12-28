import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarPlus, ChevronRight } from 'lucide-react';
import { AxiosError } from 'axios';
import { teamEventApi } from '@/services/api';
import {
	AttendanceStatus,
	TeamEventType,
	type TeamEvent,
	type TeamEventInput,
} from '@types';
import { APP_TIME_ZONE, zonedDayKey, fromZonedInput } from '@/utils/date';
import AttendanceOverview from './AttendanceOverview';

interface EventsTabProps {
	teamId: string;
	teamName: string;
	teamColor?: string | null;
	/** The team's own manager; the league side sees attendance without payments. */
	seesPayments: boolean;
}

const TYPES: TeamEventType[] = [
	TeamEventType.TRAINING,
	TeamEventType.MATCH,
	TeamEventType.MEETING,
	TeamEventType.OTHER,
];

/** The team's calendar: what is planned and past, or attendance across matches. */
export default function EventsTab({ teamId, teamName, teamColor, seesPayments }: EventsTabProps) {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const accent = teamColor || '#003E7E';

	const [events, setEvents] = useState<TeamEvent[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [creating, setCreating] = useState(false);
	// In the URL, so that coming back from a match returns to the same view.
	const [searchParams, setSearchParams] = useSearchParams();
	const view = searchParams.get('view') === 'attendance' ? 'attendance' : 'events';
	const setView = (next: typeof view) =>
		setSearchParams((params) => {
			if (next === 'events') params.delete('view');
			else params.set('view', next);
			return params;
		}, { replace: true });
	const [draft, setDraft] = useState<TeamEventInput>({
		type: TeamEventType.TRAINING,
		title: '',
		startsAt: '',
		location: '',
	});

	const load = useCallback(async () => {
		try {
			const res = await teamEventApi.getByTeam(teamId);
			setEvents(res.data);
		} catch {
			setError(t('teamManagement.events.loadError'));
		} finally {
			setLoading(false);
		}
	}, [teamId, t]);

	useEffect(() => {
		void load();
	}, [load]);

	const upcoming = useMemo(() => {
		const now = Date.now();
		return {
			future: events.filter((event) => new Date(event.startsAt).getTime() >= now),
			past: events.filter((event) => new Date(event.startsAt).getTime() < now).reverse(),
		};
	}, [events]);

	const openCreate = () => {
		// Tomorrow at 18:00, as a day in the app zone.
		const tomorrow = zonedDayKey(new Date(Date.now() + 86400000));
		setDraft({
			type: TeamEventType.TRAINING,
			title: '',
			startsAt: `${tomorrow}T18:00`,
			location: '',
		});
		setError('');
		setCreating(true);
	};

	const create = async () => {
		setError('');
		try {
			await teamEventApi.create(teamId, {
				...draft,
				title: draft.title.trim(),
				// The input gives wall-clock time in the app zone; the API stores an instant.
				startsAt: fromZonedInput(draft.startsAt) ?? draft.startsAt,
				location: draft.location?.trim() || null,
			});
			setCreating(false);
			await load();
		} catch (err) {
			const axiosError = err as AxiosError<{ error: string }>;
			setError(axiosError.response?.data?.error || t('teamManagement.events.saveError'));
		}
	};

	const counts = (event: TeamEvent) => {
		const rows = event.attendances ?? [];
		return {
			in: rows.filter((row) => row.status === AttendanceStatus.ATTENDING).length,
			maybe: rows.filter((row) => row.status === AttendanceStatus.MAYBE).length,
			out: rows.filter((row) => row.status === AttendanceStatus.NOT_ATTENDING).length,
			waiting: rows.filter((row) => row.status === AttendanceStatus.NO_RESPONSE).length,
		};
	};

	const when = (event: TeamEvent) =>
		new Date(event.startsAt).toLocaleString(i18n.language, { timeZone: APP_TIME_ZONE, 
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit',
		});

	const renderEvent = (event: TeamEvent) => {
		const tally = counts(event);
		return (
			<button
				key={event.id}
				type="button"
				onClick={() => navigate(`/team-management/${teamId}/event/${event.id}`)}
				className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 text-left"
			>
				<span className="flex min-w-0 flex-1 flex-col gap-0.5">
					<span className="truncate text-[15px] font-semibold">{event.title}</span>
					<span className="truncate text-[12px] text-muted-foreground">
						{[when(event), event.location].filter(Boolean).join(' · ')}
					</span>
				</span>
				<span className="flex shrink-0 items-center gap-1.5 text-[12.5px] font-semibold tabular-nums">
					<span style={{ color: '#166534' }}>{tally.in}</span>
					<span className="text-muted-foreground">/</span>
					<span className="text-muted-foreground">
						{tally.in + tally.maybe + tally.out + tally.waiting}
					</span>
				</span>
				<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
			</button>
		);
	};

	const switcher = (
		<div role="group" aria-label={t('teamManagement.attendance.viewLabel')} className="grid grid-cols-2 gap-1 rounded-xl bg-border p-1">
			{(['events', 'attendance'] as const).map((option) => (
				<button
					key={option}
					type="button"
					aria-pressed={view === option}
					onClick={() => setView(option)}
					className={`h-11 rounded-[9px] text-sm font-semibold ${view === option ? 'bg-card shadow-sm' : 'text-subtle-foreground'}`}
				>
					{option === 'events'
						? t('teamManagement.attendance.viewEvents')
						: seesPayments
							? t('teamManagement.attendance.viewAttendancePayments')
							: t('teamManagement.attendance.title')}
				</button>
			))}
		</div>
	);

	if (view === 'attendance') {
		return (
			<div className="flex flex-col gap-4">
				{switcher}
				<AttendanceOverview teamId={teamId} teamName={teamName} accent={accent} />
			</div>
		);
	}

	if (loading) {
		return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>;
	}

	return (
		<div className="flex flex-col gap-3">
			{switcher}
			{error && <p className="text-sm text-red-600">{error}</p>}

			{creating ? (
				<div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3.5">
					<span className="tm-section-label">{t('teamManagement.events.newEvent')}</span>

					<div className="grid grid-cols-4 gap-2">
						{TYPES.map((type) => (
							<button
								key={type}
								onClick={() => setDraft((prev) => ({ ...prev, type }))}
								className="h-10 rounded-[10px] border text-[12.5px] font-semibold"
								style={draft.type === type ? { backgroundColor: accent, borderColor: accent, color: '#ffffff' } : undefined}
							>
								{t(`teamManagement.events.type.${type}`)}
							</button>
						))}
					</div>

					<input
						value={draft.title}
						onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
						placeholder={t('teamManagement.events.titlePlaceholder')}
						className="h-11 rounded-[10px] border border-border bg-input-background px-3 text-[14.5px]"
					/>
					<input
						type="datetime-local"
						value={draft.startsAt}
						onChange={(e) => setDraft((prev) => ({ ...prev, startsAt: e.target.value }))}
						className="h-11 rounded-[10px] border border-border bg-input-background px-3 text-[14.5px]"
					/>
					<input
						value={draft.location ?? ''}
						onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
						placeholder={t('teamManagement.events.locationPlaceholder')}
						className="h-11 rounded-[10px] border border-border bg-input-background px-3 text-[14.5px]"
					/>

					<div className="flex gap-2">
						<button
							onClick={() => setCreating(false)}
							className="h-11 flex-1 rounded-[10px] border border-border text-[14.5px] font-semibold"
						>
							{t('common.cancel')}
						</button>
						<button
							onClick={() => void create()}
							disabled={!draft.title.trim() || !draft.startsAt}
							className="h-11 flex-1 rounded-[10px] text-[15px] font-semibold text-white disabled:opacity-60"
							style={{ backgroundColor: accent }}
						>
							{t('common.create')}
						</button>
					</div>
				</div>
			) : (
				<button
					onClick={openCreate}
					className="flex h-11 items-center justify-center gap-2 rounded-[10px] text-[14.5px] font-semibold text-white"
					style={{ backgroundColor: accent }}
				>
					<CalendarPlus className="size-4" aria-hidden />
					{t('teamManagement.events.add')}
				</button>
			)}

			{upcoming.future.length === 0 && upcoming.past.length === 0 && (
				<div className="rounded-xl border border-dashed border-border p-6 text-center">
					<p className="text-sm text-muted-foreground">{t('teamManagement.events.empty')}</p>
				</div>
			)}

			{upcoming.future.length > 0 && (
				<div className="flex flex-col gap-2">
					<span className="tm-section-label">{t('teamManagement.events.upcoming')}</span>
					{upcoming.future.map(renderEvent)}
				</div>
			)}

			{upcoming.past.length > 0 && (
				<div className="flex flex-col gap-2">
					<span className="tm-section-label">{t('teamManagement.events.past')}</span>
					{upcoming.past.map(renderEvent)}
				</div>
			)}
		</div>
	);
}
