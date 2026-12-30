import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Home, ListOrdered, SlidersHorizontal, Users } from 'lucide-react';
import ManagerFrame, { InitialsMark, PlaceHeader, PlaceSide, TabHeader as FrameTabHeader } from '@/components/manager/ManagerFrame';
import LogoImage from '@/components/LogoImage';
import { useAuth } from '@/context/AuthContext';
import { useGoBack } from '@/hooks';
import { SeasonStatus, Visibility } from '@types';
import { strictest } from '@/utils/visibility';
import { useSeason } from '../workspace';
import { SEASON_ACCENT } from './util';

export { headerAction } from '@/components/manager/ManagerFrame';

export type SeasonTab = 'home' | 'games' | 'teams' | 'table' | 'settings';

/** What opens over a screen; it lives in the address, so back closes it. */
export type SeasonView = 'start' | 'dates' | 'generate' | 'import' | 'playoff' | 'registrations' | 'groups' | 'email' | 'scoring' | 'web';

export const tabPath = (seasonId: string, tab: SeasonTab, extra = '') =>
	`/season-management/${seasonId}${tab === 'home' ? (extra && `?${extra}`) : `?tab=${tab}${extra && `&${extra}`}`}`;

export const viewPath = (seasonId: string, tab: SeasonTab, view: SeasonView, extra = '') =>
	tabPath(seasonId, tab, `view=${view}${extra && `&${extra}`}`);

/** Round 0 stands for the games without a round, play-off included. */
export const datesPath = (seasonId: string, round: number | null) =>
	viewPath(seasonId, 'games', 'dates', `round=${round ?? 0}`);

export const gamePath = (seasonId: string, gameId: string) => `/season-management/${seasonId}/game/${gameId}`;

/** Navy for surfaces and marks. Links are the app's blue, which reads as a link where navy would not. */
export const SEASON_THEME = {
	'--team': SEASON_ACCENT,
	'--team-ink': '#ffffff',
	'--team-text': '#0B5BE0',
	'--team-mark': SEASON_ACCENT,
	'--team-soft': '#E8F1FF',
	'--team-pressed': '#334155',
	'--team-hover': '#1E293B',
} as CSSProperties;

interface ShellProps {
	tab: SeasonTab;
	header: ReactNode;
	children: ReactNode;
	/** Takes the place of the bottom menu while something is being filled in. */
	footer?: ReactNode;
	/** Switching between the main screens leaves no trail, so back leaves the season. */
	replace?: boolean;
	wide?: boolean;
}

/** The season's own frame. */
export default function Shell({ tab, ...frame }: ShellProps) {
	const { t } = useTranslation();
	const { season, sections } = useSeason();
	const place = usePlace();

	const items = [
		{ id: 'home' as const, icon: Home, label: t('seasonHub.nav.home') },
		{ id: 'games' as const, icon: CalendarDays, label: t('seasonHub.nav.games'), count: sections.waiting.length },
		{ id: 'teams' as const, icon: Users, label: t('seasonHub.nav.teams') },
		{ id: 'table' as const, icon: ListOrdered, label: t('seasonHub.nav.table') },
		{ id: 'settings' as const, icon: SlidersHorizontal, label: t('seasonHub.nav.settings') },
	].map((item) => ({ ...item, to: tabPath(season.id, item.id) }));

	return (
		<ManagerFrame
			theme={SEASON_THEME}
			label={t('seasonHub.nav.label')}
			items={items}
			current={tab}
			side={<PlaceSide {...place} />}
			{...frame}
		/>
	);
}

/** The league and its season, with what a visitor cannot tell: not running yet, over, or out of the lists. */
/** The season's mark: its league's logo, or the initials when it has none. */
export function SeasonMark({ size }: { size: number }) {
	const { season } = useSeason();
	return (
		<LogoImage
			src={season.league?.logo}
			className="shrink-0 rounded-lg object-cover"
			style={{ width: size, height: size }}
			fallback={<InitialsMark name={season.league?.name ?? season.name} size={size} />}
		/>
	);
}

function usePlace() {
	const { t } = useTranslation();
	const { season, isOwn, archived } = useSeason();
	const { isAdmin } = useAuth();
	// An administrator came from their own list of seasons.
	const visitor = isAdmin() && !isOwn;
	const goBack = useGoBack('/admin/seasons');
	const visibility = strictest(season.league?.visibility, season.visibility);
	const state = archived
		? t('seasonHub.state.archived')
		: season.status !== SeasonStatus.ACTIVE
			? t(`seasonHub.state.${season.status}`)
			: visibility !== Visibility.PUBLIC && t(`visibility.levels.${visibility}`);
	const name = season.league?.name ?? season.name;

	return {
		mark: <SeasonMark size={44} />,
		name,
		detail: [season.league && season.name, state].filter(Boolean).join(' · '),
		switchTo: visitor ? undefined : { to: '/season-management/my-seasons', label: t('seasonHub.switchSeason') },
		onBack: visitor ? goBack : undefined,
	};
}

/** Home: which season this is. */
export function HomeHeader() {
	const { t } = useTranslation();
	return <PlaceHeader {...usePlace()} title={t('seasonHub.nav.home')} help={{ to: '/docs/sprava-sezony', label: t('teamHub.help') }} />;
}

/** One of the season's main screens: its name and, when there is one, the thing to add there. */
export function TabHeader(props: { title: string; action?: ReactNode }) {
	return <FrameTabHeader mark={<SeasonMark size={36} />} {...props} />;
}
