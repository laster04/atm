import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Banknote, CalendarDays, ChevronDown, CircleHelp, Home, Shield, UserCheck, Users } from 'lucide-react';
import TeamCrest from '@components/public/TeamCrest';
import { useGoBack } from '@/hooks';
import { useWorkspace } from '../workspace';
import { teamTheme } from '../teamColor';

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

/** The team's own frame: five places, at the bottom on a phone and at the side on a computer. */
export default function Shell({ tab, header, children, footer, replace, wide }: ShellProps) {
	const { t } = useTranslation();
	const { team, seesPayments, owed, isOwn } = useWorkspace();
	const goBack = useGoBack('/team-management/my-teams');

	const items = [
		{ id: 'home' as const, icon: Home, label: t('teamHub.nav.home') },
		{ id: 'program' as const, icon: CalendarDays, label: t('teamHub.nav.program') },
		{ id: 'players' as const, icon: Users, label: t('teamHub.nav.players') },
		// The league side sees who came but not who paid.
		seesPayments
			? { id: 'payments' as const, icon: Banknote, label: t('teamHub.nav.payments'), count: owed }
			: { id: 'payments' as const, icon: UserCheck, label: t('teamHub.nav.attendance') },
		{ id: 'team' as const, icon: Shield, label: t('teamHub.nav.team') },
	];
	const width = wide ? 'lg:max-w-6xl' : 'lg:max-w-3xl';

	return (
		<div className="flex min-h-screen flex-col bg-background text-[15px] lg:flex-row" style={teamTheme(team.primaryColor)}>
			<aside className="hidden w-60 shrink-0 bg-[color:var(--team)] text-[color:var(--team-ink)] lg:block">
				<div className="sticky top-0 flex flex-col gap-5 px-4 py-6">
					{!isOwn && (
						<button type="button" onClick={goBack} className="-mb-2 flex h-11 items-center gap-2 px-1 text-[15px] font-semibold">
							<ArrowLeft className="size-5" aria-hidden />
							{t('common.back')}
						</button>
					)}
					<TeamName switcher={isOwn} />
					<nav aria-label={t('teamHub.nav.label')} className="flex flex-col gap-1">
						{items.map((item) => (
							<Link
								key={item.id}
								to={tabPath(team.id, item.id)}
								replace={replace}
								aria-current={item.id === tab ? 'page' : undefined}
								className={`flex h-12 items-center gap-3 rounded-lg px-3.5 text-base ${
									item.id === tab ? 'bg-black/20 font-bold' : 'font-medium hover:bg-black/10'
								}`}
							>
								<item.icon className="size-[22px]" aria-hidden />
								{item.label}
								{!!item.count && (
									<span className="ml-auto min-w-6 rounded-full bg-white px-1.5 text-center text-[13px] font-extrabold tabular-nums leading-6 text-foreground">
										{item.count}
									</span>
								)}
							</Link>
						))}
					</nav>
				</div>
			</aside>

			<div className="flex min-w-0 flex-1 flex-col">
				<header className="tm-team-header sticky top-0 z-10 bg-[color:var(--team)] text-[color:var(--team-ink)] lg:static lg:bg-transparent lg:text-foreground">
					<div className={`w-full px-4 lg:px-8 lg:pt-6 ${width}`}>{header}</div>
				</header>
				<main className={`w-full flex-1 px-4 pt-[18px] lg:px-8 lg:pb-12 ${width} ${footer ? 'pb-6' : 'pb-[calc(6rem+env(safe-area-inset-bottom,0px))]'}`}>
					{children}
				</main>

				{footer ? (
					<div className="sticky bottom-0 z-10 border-t border-border bg-card pb-[env(safe-area-inset-bottom,0px)]">
						<div className={`w-full px-4 py-3 lg:px-8 ${width}`}>{footer}</div>
					</div>
				) : (
					<nav
						aria-label={t('teamHub.nav.label')}
						className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
					>
						{items.map((item) => (
							<Link
								key={item.id}
								to={tabPath(team.id, item.id)}
								replace={replace}
								aria-current={item.id === tab ? 'page' : undefined}
								className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[13px] ${
									item.id === tab ? 'font-bold text-[color:var(--team-text)]' : 'font-medium text-subtle-foreground'
								}`}
							>
								<item.icon className="size-6" strokeWidth={item.id === tab ? 2.3 : 1.9} aria-hidden />
								{item.label}
								{!!item.count && (
									<span className="absolute left-1/2 top-1.5 ml-1.5 h-[18px] min-w-[18px] rounded-full bg-destructive-strong px-1 text-center text-[11.5px] font-bold tabular-nums leading-[18px] text-white">
										{item.count}
									</span>
								)}
							</Link>
						))}
					</nav>
				)}
			</div>
		</div>
	);
}

/** Crest, name and season; for a manager also the way to their other teams. */
function TeamName({ switcher }: { switcher: boolean }) {
	const { t } = useTranslation();
	const { team } = useWorkspace();
	const content = (
		<>
			<Crest size={44} />
			<span className="flex min-w-0 flex-col">
				<span className="flex min-w-0 items-center gap-1 text-[19px] font-extrabold leading-tight">
					<span className="truncate">{team.name}</span>
					{switcher && <ChevronDown className="size-[18px] shrink-0" aria-hidden />}
				</span>
				{team.season && <span className="truncate text-sm">{team.season.name}</span>}
			</span>
		</>
	);
	const row = 'flex min-w-0 flex-1 items-center gap-3 lg:flex-none';
	return switcher ? (
		<Link to="/team-management/my-teams" className={row} aria-label={`${team.name}, ${t('teamHub.switchTeam')}`}>{content}</Link>
	) : (
		<div className={row}>{content}</div>
	);
}

/** The team's mark on its own colour: the logo, or the initials on white. */
function Crest({ size }: { size: number }) {
	const { team } = useWorkspace();
	if (team.logo) return <TeamCrest team={team} size={size} className="bg-white" />;
	const initials = team.name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('');
	return (
		<span
			aria-hidden
			className="flex shrink-0 items-center justify-center rounded-lg bg-white font-extrabold text-[color:var(--team-text)]"
			style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
		>
			{initials}
		</span>
	);
}

/** Home: whose team this is. The computer has the same in its side menu. */
export function HomeHeader() {
	const { t } = useTranslation();
	const { isOwn } = useWorkspace();
	const goBack = useGoBack('/team-management/my-teams');
	return (
		<>
			<div className="flex items-center gap-2 py-3.5 lg:hidden">
				{!isOwn && (
					<button type="button" onClick={goBack} aria-label={t('common.back')} className="-ml-2.5 flex size-11 shrink-0 items-center justify-center">
						<ArrowLeft className="size-[22px]" aria-hidden />
					</button>
				)}
				<TeamName switcher={isOwn} />
				<Link to="/docs/sprava-tymu" aria-label={t('teamHub.help')} className="-mr-2 flex size-11 shrink-0 items-center justify-center">
					<CircleHelp className="size-6" aria-hidden />
				</Link>
			</div>
			<h1 className="hidden text-3xl font-extrabold tracking-tight lg:block">{t('teamHub.nav.home')}</h1>
		</>
	);
}

/** One of the main screens: its name and, when there is one, the thing to add there. */
export function TabHeader({ title, action }: { title: string; action?: ReactNode }) {
	return (
		<div className="flex min-h-[72px] items-center gap-3 py-3">
			<span className="lg:hidden"><Crest size={36} /></span>
			<h1 className="min-w-0 flex-1 truncate text-[23px] font-extrabold tracking-tight lg:text-3xl">{title}</h1>
			{action}
		</div>
	);
}

export const headerAction =
	'flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[15px] font-bold text-[color:var(--team-text)] lg:bg-[color:var(--team)] lg:text-[color:var(--team-ink)]';

interface DetailHeaderProps {
	/** Where back leads when the page was opened straight from a link. */
	fallback: string;
	backLabel: string;
	title: string;
	subtitle?: ReactNode;
	mark?: ReactNode;
	actions?: ReactNode;
}

/** A page one step down: a match, a training, a player. */
export function DetailHeader({ fallback, backLabel, title, subtitle, mark, actions }: DetailHeaderProps) {
	const goBack = useGoBack(fallback);
	return (
		<div className="flex flex-col gap-1.5 pb-4 pt-1.5">
			<div className="flex items-center justify-between gap-3">
				<button type="button" onClick={goBack} className="-ml-1.5 flex h-11 items-center gap-1.5 text-[15px] font-semibold">
					<ArrowLeft className="size-5" aria-hidden />
					{backLabel}
				</button>
				{actions && <div className="flex items-center gap-4">{actions}</div>}
			</div>
			<div className="flex items-center gap-3">
				{mark}
				<div className="min-w-0 flex-1">
					<h1 className="text-[21px] font-extrabold leading-tight tracking-tight lg:text-[26px]">{title}</h1>
					{subtitle && <p className="text-[14.5px]">{subtitle}</p>}
				</div>
			</div>
		</div>
	);
}
