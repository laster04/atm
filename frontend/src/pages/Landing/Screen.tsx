import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, ChevronRight, Trophy } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { gameApi, leagueApi } from '@/services/api';
import type { Game, League } from '@types';
import LeagueLogo from '@/components/LeagueLogo';
import { MatchRow, Panel, PublicFooter, PublicHeader, SearchBox } from '@/components/public';
import { heroImage } from '@/components/public/hero';
import { leaguePath, seasonPath } from '@/utils/addresses';
import { formatDateShort } from '@/utils/date';
import { localizedPath, type LocalizedPage } from '@/i18n/localized';
import PricingSection from './components/PricingSection';

const SHOWN = 4;

const ORGANISERS: { kind: 'league' | 'tournament'; page: LocalizedPage }[] = [
	{ kind: 'league', page: 'forLeagues' },
	{ kind: 'tournament', page: 'forTournaments' },
];

/**
 * The home page answers a visitor first: find a team, see what is next and how
 * it ended. Organisers have a way down to their part and to the price list,
 * which the ads lead to as well (#cenik).
 */
export default function LandingScreen() {
	const { user } = useAuth();
	const { t, i18n } = useTranslation();
	// null until they arrive, so the page keeps the place and does not jump.
	const [upcoming, setUpcoming] = useState<Game[] | null>(null);
	const [results, setResults] = useState<Game[] | null>(null);
	const [leagues, setLeagues] = useState<League[] | null>(null);

	useDocumentTitle(['Amateur Team Manager']);

	useEffect(() => {
		const failed = (set: (items: []) => void) => (error: unknown) => { console.error(error); set([]); };
		// Enough upcoming games to say when each league plays next.
		Promise.all([gameApi.getPublic({ scope: 'live', take: SHOWN }), gameApi.getPublic({ scope: 'upcoming', take: 30 })])
			.then(([live, next]) => {
				const playing = new Set(live.data.items.map((game) => game.id));
				setUpcoming([...live.data.items, ...next.data.items.filter((game) => !playing.has(game.id))]);
			})
			.catch(failed(setUpcoming));
		gameApi.getPublic({ scope: 'results', take: SHOWN }).then((res) => setResults(res.data.items)).catch(failed(setResults));
		leagueApi.getAll().then((res) => setLeagues(res.data)).catch(failed(setLeagues));
	}, []);

	// Leagues that play soonest come first; the rest follow by name, as they came.
	const sorted = useMemo(() => {
		const next = new Map<string, string>();
		for (const game of upcoming ?? []) {
			const league = game.season?.league?.id;
			if (league && game.date && !next.has(league)) next.set(league, game.date);
		}
		return (leagues ?? [])
			.map((league) => ({ league, next: next.get(league.id) }))
			.sort((a, b) => (a.next ?? '9').localeCompare(b.next ?? '9'));
	}, [leagues, upcoming]);

	const { hash } = useLocation();
	useEffect(() => {
		if (hash === '#poradatele') document.getElementById('poradatele')?.scrollIntoView();
	}, [hash]);

	const hero = heroImage();

	const more = (to: string) => (
		<Link to={to} className="-my-2 flex min-h-9 items-center gap-1 text-sm font-semibold text-primary hover:underline">
			{t('public.home.all')}
			<ChevronRight className="size-4" aria-hidden />
		</Link>
	);
	const matches = (title: string, games: Game[] | null, to: string) => games?.length !== 0 && (
		<Panel flush title={title} action={more(to)}>
			{!games && Array.from({ length: SHOWN }, (_, place) => (
				<div key={place} className="flex h-[103px] items-center border-b border-border-subtle px-5 last:border-0">
					<span className="h-4 w-full animate-pulse rounded bg-muted" />
				</div>
			))}
			{games?.slice(0, SHOWN).map((game) => (
				<MatchRow key={game.id} game={game} caption={game.season?.league?.name} fallback={`${seasonPath(game.season ?? { id: game.seasonId })}?tab=schedule`} />
			))}
		</Panel>
	);

	return (
		<div className="flex min-h-screen flex-col bg-background">
			<PublicHeader />

			<main>
				<section className="relative bg-navy text-white">
					{/* The photograph is for wider screens only; a phone gets the search and the matches sooner. */}
					<picture>
						<source media="(max-width: 640px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" />
						<img src={hero.src} alt="" aria-hidden className="absolute inset-0 hidden size-full object-cover sm:block" style={{ objectPosition: '55% 55%' }} />
					</picture>
					<div
						aria-hidden
						className="absolute inset-0 hidden sm:block"
						style={{ background: 'linear-gradient(100deg, rgba(15,23,42,0.95) 0%, rgba(15,23,42,0.85) 42%, rgba(15,23,42,0.45) 78%, rgba(15,23,42,0.25) 100%)' }}
					/>
					<div className="relative mx-auto flex max-w-[1600px] flex-col px-4 pb-6 pt-4 sm:px-8 sm:pb-20 sm:pt-20">
						<h1 className="text-[32px] font-extrabold leading-tight tracking-tight sm:text-[56px]">{t('public.home.title')}</h1>
						<p className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-white/80 sm:mt-3 sm:text-lg">{t('public.home.subtitle')}</p>
						<SearchBox tone="large" className="mt-4 w-full max-w-xl sm:mt-6" />
						<a href="#poradatele" className="mt-2 inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] font-semibold text-brand hover:underline sm:mt-4">
							{t('public.home.organisers.title')}
							<ArrowRight className="size-4" aria-hidden />
						</a>
					</div>
				</section>

				<div className="mx-auto grid w-full max-w-[1600px] items-start gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-8 sm:py-8 lg:grid-cols-3">
					{matches(t('public.landing.nextTitle'), upcoming, '/games')}
					{matches(t('seasonDetail.overview.recentResults'), results, '/games?scope=results')}

					<Panel flush title={t('public.nav.competitions')} action={more('/leagues')}>
						{!leagues && <div className="h-[276px]" />}
						{sorted.slice(0, 5).map(({ league, next }) => (
							<Link key={league.id} to={leaguePath(league)} className="flex min-h-[68px] items-center gap-3 border-b border-border-subtle px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5">
								<LeagueLogo name={league.name} logo={league.logo} className="size-10 rounded-xl text-base" />
								<span className="flex min-w-0 flex-1 flex-col gap-0.5">
									<span className="font-bold leading-tight [overflow-wrap:anywhere]">{league.name}</span>
									<span className="text-[13px] text-subtle-foreground">
										{[t(`sports.${league.sportType}`), next && t('seasonDetail.teams.next', { date: formatDateShort(next, i18n.language) })].filter(Boolean).join(' · ')}
									</span>
								</span>
								<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
							</Link>
						))}
						<Link to="/tournaments" className="flex min-h-[68px] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5">
							<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"><Trophy className="size-5" aria-hidden /></span>
							<span className="flex min-w-0 flex-1 flex-col gap-0.5">
								<span className="font-bold leading-tight">{t('public.nav.tournaments')}</span>
								<span className="text-[13px] text-subtle-foreground">{t('public.home.tournaments')}</span>
							</span>
							<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
						</Link>
					</Panel>
				</div>

				<section id="poradatele" className="scroll-mt-14 bg-navy text-white sm:scroll-mt-[68px]">
					<div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-9 sm:px-8 sm:py-14 lg:grid-cols-3 lg:gap-10">
						<div className="flex flex-col gap-2.5">
							<h2 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{t('public.home.organisers.title')}</h2>
							<p className="text-[15px] leading-relaxed text-white/80">{t('public.home.organisers.text')}</p>
							<div className="mt-2 grid grid-cols-2 gap-2.5 sm:flex">
								<Link
									to={user ? '/dashboard' : '/register'}
									className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-bold text-brand-ink transition-opacity hover:opacity-90 sm:px-6"
								>
									{t(user ? 'public.nav.dashboard' : 'landing.hero.ctaStarted')}
									<ArrowRight className="size-4" aria-hidden />
								</Link>
								<a href="#cenik" className="flex h-12 items-center justify-center rounded-xl border border-white/30 px-4 text-[15px] font-semibold hover:bg-white/10 sm:px-6">
									{t('public.landing.pricing.kicker')}
								</a>
							</div>
						</div>
						{ORGANISERS.map(({ kind, page }) => (
							<div key={kind} className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/5 p-5 sm:p-6">
								<h3 className="text-xl font-bold">{t(`public.home.organisers.${kind}.title`)}</h3>
								<ul className="flex flex-1 flex-col gap-2">
									{(t(`public.home.organisers.${kind}.points`, { returnObjects: true }) as string[]).map((point) => (
										<li key={point} className="flex items-start gap-2 text-[15px] text-white/90">
											<Check className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
											{point}
										</li>
									))}
								</ul>
								<Link to={localizedPath(page, i18n.language)} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/30 px-4 text-[15px] font-semibold hover:bg-white/10">
									{t(`public.home.organisers.${kind}.action`)}
									<ArrowRight className="size-4" aria-hidden />
								</Link>
							</div>
						))}
					</div>
				</section>

				<PricingSection signedIn={!!user} />
			</main>

			<PublicFooter />
		</div>
	);
}
