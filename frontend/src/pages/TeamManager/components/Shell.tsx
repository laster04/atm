import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Banknote, CalendarDays, Home, Shield, UserCheck, Users } from 'lucide-react';
import ManagerFrame, { InitialsMark, PlaceHeader, PlaceSide, TabHeader as FrameTabHeader } from '@/components/manager/ManagerFrame';
import TeamCrest from '@components/public/TeamCrest';
import { useGoBack } from '@/hooks';
import { useWorkspace } from '../workspace';
import { teamTheme } from '../teamColor';

export { DetailHeader, headerAction } from '@/components/manager/ManagerFrame';

export type TeamTab = 'home' | 'program' | 'players' | 'payments' | 'team';

export const tabPath = (teamId: string, tab: TeamTab, extra = '') =>
	`/team-management/${teamId}${tab === 'home' ? (extra && `?${extra}`) : `?tab=${tab}${extra && `&${extra}`}`}`;

interface ShellProps {
	tab: TeamTab;
	header: ReactNode;
	children: ReactNode;
	/** Takes the place of the bottom menu while something is being filled in. */
	footer?: ReactNode;
	/** Switching between the main screens leaves no trail, so back leaves the team. */
	replace?: boolean;
	wide?: boolean;
}

/** The team's own frame, in its colour. */
export default function Shell({ tab, ...frame }: ShellProps) {
	const { t } = useTranslation();
	const { team, seesPayments, owed } = useWorkspace();
	const place = usePlace();

	const items = [
		{ id: 'home' as const, icon: Home, label: t('teamHub.nav.home') },
		{ id: 'program' as const, icon: CalendarDays, label: t('teamHub.nav.program') },
		{ id: 'players' as const, icon: Users, label: t('teamHub.nav.players') },
		// The league side sees who came but not who paid.
		seesPayments
			? { id: 'payments' as const, icon: Banknote, label: t('teamHub.nav.payments'), count: owed }
			: { id: 'payments' as const, icon: UserCheck, label: t('teamHub.nav.attendance') },
		{ id: 'team' as const, icon: Shield, label: t('teamHub.nav.team') },
	].map((item) => ({ ...item, to: tabPath(team.id, item.id) }));

	return (
		<ManagerFrame
			theme={teamTheme(team.primaryColor)}
			label={t('teamHub.nav.label')}
			items={items}
			current={tab}
			side={<PlaceSide {...place} />}
			{...frame}
		/>
	);
}

/** Crest, name and season; for a manager also the way to their other teams. */
function usePlace() {
	const { t } = useTranslation();
	const { team, isOwn } = useWorkspace();
	const goBack = useGoBack('/team-management/my-teams');
	return {
		mark: <Crest size={44} />,
		name: team.name,
		detail: team.season?.name,
		switchTo: isOwn ? { to: '/team-management/my-teams', label: t('teamHub.switchTeam') } : undefined,
		onBack: isOwn ? undefined : goBack,
	};
}

/** The team's mark on its own colour: the logo, or the initials on white. */
function Crest({ size }: { size: number }) {
	const { team } = useWorkspace();
	if (team.logo) return <TeamCrest team={team} size={size} className="bg-white" />;
	return <InitialsMark name={team.name} size={size} />;
}

/** Home: whose team this is. */
export function HomeHeader() {
	const { t } = useTranslation();
	return <PlaceHeader {...usePlace()} title={t('teamHub.nav.home')} help={{ to: '/docs/sprava-tymu', label: t('teamHub.help') }} />;
}

/** One of the team's main screens: its name and, when there is one, the thing to add there. */
export function TabHeader(props: { title: string; action?: ReactNode }) {
	return <FrameTabHeader mark={<Crest size={36} />} {...props} />;
}
