import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronDown, CircleHelp, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGoBack } from '@/hooks';

export interface FrameItem<T extends string = string> {
	id: T;
	icon: LucideIcon;
	label: string;
	to: string;
	/** How many things wait there. */
	count?: number;
}

interface ManagerFrameProps {
	/** `--team` and its companions: the team's own colour, or the season navy. */
	theme: CSSProperties;
	/** What the menu is called for a screen reader. */
	label: string;
	items: FrameItem[];
	current: string;
	/** Above the menu on a computer: whose place this is and the way out. */
	side: ReactNode;
	header: ReactNode;
	children: ReactNode;
	/** Takes the place of the bottom menu while something is being filled in. */
	footer?: ReactNode;
	/** Switching between the main screens leaves no trail, so back leaves the place. */
	replace?: boolean;
	wide?: boolean;
}

/** The managers' frame: five places, at the bottom on a phone and at the side on a computer. */
export default function ManagerFrame({ theme, label, items, current, side, header, children, footer, replace, wide }: ManagerFrameProps) {
	const width = wide ? 'lg:max-w-6xl' : 'lg:max-w-3xl';

	return (
		<div className="flex min-h-screen flex-col bg-background text-[15px] lg:flex-row" style={theme}>
			<aside className="hidden w-60 shrink-0 bg-[color:var(--team)] text-[color:var(--team-ink)] lg:block">
				<div className="sticky top-0 flex flex-col gap-5 px-4 py-6">
					{side}
					<nav aria-label={label} className="flex flex-col gap-1">
						{items.map((item) => (
							<Link
								key={item.id}
								to={item.to}
								replace={replace}
								aria-current={item.id === current ? 'page' : undefined}
								className={`flex h-12 items-center gap-3 rounded-lg px-3.5 text-base ${
									item.id === current ? 'bg-[color:var(--team-pressed)] font-bold' : 'font-medium hover:bg-[color:var(--team-hover)]'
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
						aria-label={label}
						className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-[repeat(5,minmax(max-content,1fr))] border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
					>
						{items.map((item) => (
							<Link
								key={item.id}
								to={item.to}
								replace={replace}
								aria-current={item.id === current ? 'page' : undefined}
								className={`relative flex h-16 flex-col items-center justify-center gap-1 px-1 text-[13px] ${
									item.id === current ? 'font-bold text-[color:var(--team-mark)]' : 'font-medium text-subtle-foreground'
								}`}
							>
								<item.icon className="size-6" strokeWidth={item.id === current ? 2.3 : 1.9} aria-hidden />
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

interface PlaceProps {
	mark: ReactNode;
	name: string;
	detail?: string;
	/** Where to pick another one, for a manager of more than one. */
	switchTo?: { to: string; label: string };
	/** The way out for someone looking in from elsewhere. */
	onBack?: () => void;
}

/** Whose place this is: its mark, name and what it is part of. */
function PlaceName({ mark, name, detail, switchTo }: PlaceProps) {
	const content = (
		<>
			{mark}
			<span className="flex min-w-0 flex-col">
				<span className="flex min-w-0 items-center gap-1 text-[19px] font-extrabold leading-tight">
					<span className="truncate">{name}</span>
					{switchTo && <ChevronDown className="size-[18px] shrink-0" aria-hidden />}
				</span>
				{detail && <span className="truncate text-sm">{detail}</span>}
			</span>
		</>
	);
	const row = 'flex min-w-0 flex-1 items-center gap-3 lg:flex-none';
	return switchTo ? (
		<Link to={switchTo.to} className={row} aria-label={`${name}, ${switchTo.label}`}>{content}</Link>
	) : (
		<div className={row}>{content}</div>
	);
}

/** Above the side menu on a computer. */
export function PlaceSide(place: PlaceProps) {
	const { t } = useTranslation();
	return (
		<>
			{place.onBack && (
				<button type="button" onClick={place.onBack} className="-mb-2 flex h-11 items-center gap-2 px-1 text-[15px] font-semibold">
					<ArrowLeft className="size-5" aria-hidden />
					{t('common.back')}
				</button>
			)}
			<PlaceName {...place} />
		</>
	);
}

/** Home on a phone: whose place this is. The computer has the same in its side menu. */
export function PlaceHeader({ title, help, ...place }: PlaceProps & { title: string; help: { to: string; label: string } }) {
	const { t } = useTranslation();
	return (
		<>
			<div className="flex items-center gap-2 py-3.5 lg:hidden">
				{place.onBack && (
					<button type="button" onClick={place.onBack} aria-label={t('common.back')} className="-ml-2.5 flex size-11 shrink-0 items-center justify-center">
						<ArrowLeft className="size-[22px]" aria-hidden />
					</button>
				)}
				<PlaceName {...place} />
				<Link to={help.to} aria-label={help.label} className="-mr-2 flex size-11 shrink-0 items-center justify-center">
					<CircleHelp className="size-6" aria-hidden />
				</Link>
			</div>
			<h1 className="hidden min-h-[72px] items-center text-3xl font-extrabold tracking-tight lg:flex">{title}</h1>
		</>
	);
}

/** One of the main screens: its name and, when there is one, the thing to add there. */
export function TabHeader({ title, mark, action }: { title: string; mark: ReactNode; action?: ReactNode }) {
	return (
		<div className="flex min-h-[72px] items-center gap-3 py-3">
			<span className="lg:hidden">{mark}</span>
			<h1 className="min-w-0 flex-1 truncate text-[23px] font-extrabold tracking-tight lg:text-3xl">{title}</h1>
			{action}
		</div>
	);
}

export const headerAction =
	'flex h-11 shrink-0 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[15px] font-bold text-[color:var(--team-mark)] lg:bg-[color:var(--team)] lg:text-[color:var(--team-ink)]';

/** Initials in the frame's colour on white, for a mark that sits on that colour. */
export function InitialsMark({ name, size }: { name: string; size: number }) {
	const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('');
	return (
		<span
			aria-hidden
			className="flex shrink-0 items-center justify-center rounded-lg bg-white font-extrabold text-[color:var(--team-mark)]"
			style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
		>
			{initials}
		</span>
	);
}

interface DetailHeaderProps {
	/** Where back leads when the page was opened straight from a link. */
	fallback: string;
	backLabel: string;
	title: string;
	subtitle?: ReactNode;
	mark?: ReactNode;
	actions?: ReactNode;
}

/** A page one step down from a main screen. */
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
