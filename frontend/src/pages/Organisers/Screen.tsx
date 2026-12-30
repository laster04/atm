import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
	ArrowRight, BarChart3, CalendarDays, Globe, Handshake, ListOrdered, MapPin, Smartphone, Trophy, Users, UserPlus, type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { PublicHero } from '@/components/public';
import { localizedPath } from '@/i18n/localized';

type Kind = 'leagues' | 'tournaments';

/** What each page says, in order; the texts are organisers.<kind> in the locale files. */
const CONTENT: Record<Kind, { features: [string, LucideIcon][]; faq: string[]; example: string; docs: string }> = {
	leagues: {
		features: [
			['schedule', CalendarDays], ['table', ListOrdered], ['results', Smartphone], ['stats', BarChart3],
			['playoff', Trophy], ['registrations', UserPlus], ['public', Globe], ['teams', Users],
		],
		faq: ['sports', 'excel', 'results', 'accounts', 'visibility'],
		example: '/leagues',
		docs: '/docs/zacinate-jako-manazer-sezony',
	},
	tournaments: {
		features: [
			['groups', ListOrdered], ['bracket', Trophy], ['registrations', UserPlus],
			['public', Globe], ['courts', MapPin], ['sponsors', Handshake],
		],
		faq: ['price', 'accounts', 'sports', 'yearly'],
		example: '/tournaments',
		docs: '/docs/turnaje-skupiny-a-playoff',
	},
};

const STEPS = ['first', 'second', 'third'];

/** What ATM does for the people who run a league, or a tournament. */
export default function OrganisersScreen({ kind }: { kind: Kind }) {
	const { user } = useAuth();
	const { t, i18n } = useTranslation();
	const { features, faq, example, docs } = CONTENT[kind];
	const start = user ? '/dashboard' : '/register';
	useDocumentTitle([t(`organisers.${kind}.nav`)]);

	return (
		<>
			<PublicHero
				size="tall"
				kicker={t('organisers.footer')}
				title={t(`organisers.${kind}.title`)}
				subtitle={t(`organisers.${kind}.subtitle`)}
				crumbs={[
					{ label: t('public.nav.home'), to: localizedPath('home', i18n.language) },
					{ label: t(`organisers.${kind}.nav`) },
				]}
				actions={
					<>
						<Link to={start} className="flex h-12 items-center gap-2 rounded-xl bg-brand px-6 text-[15px] font-bold text-brand-ink transition-opacity hover:opacity-90">
							{t(`organisers.${kind}.cta`)}
							<ArrowRight className="size-4.5" />
						</Link>
						<Link to={example} className="flex h-12 items-center rounded-xl border border-white/40 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-white/10">
							{t(`organisers.${kind}.example`)}
						</Link>
					</>
				}
			/>

			<div className="mx-auto flex max-w-[1200px] flex-col gap-16 px-4 py-14 sm:px-8">
				<section className="flex flex-col gap-6">
					<h2 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{t('organisers.features')}</h2>
					<ul className={`grid gap-4 sm:grid-cols-2 ${features.length % 3 === 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
						{features.map(([key, Icon]) => (
							<li key={key} className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-6">
								<Icon className="size-6 text-primary" aria-hidden />
								<h3 className="text-lg font-bold leading-snug">{t(`organisers.${kind}.features.${key}.title`)}</h3>
								<p className="text-sm leading-relaxed text-subtle-foreground">{t(`organisers.${kind}.features.${key}.text`)}</p>
							</li>
						))}
					</ul>
				</section>

				<section className="flex flex-col gap-6">
					<h2 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{t('organisers.steps')}</h2>
					<ol className="grid gap-6 md:grid-cols-3">
						{STEPS.map((key, index) => (
							<li key={key} className="flex gap-4">
								<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{index + 1}</span>
								<div className="flex flex-col gap-1.5">
									<h3 className="pt-0.5 text-lg font-bold leading-snug">{t(`organisers.${kind}.steps.${key}.title`)}</h3>
									<p className="text-sm leading-relaxed text-subtle-foreground">{t(`organisers.${kind}.steps.${key}.text`)}</p>
								</div>
							</li>
						))}
					</ol>
				</section>

				<section className="flex flex-col gap-6">
					<h2 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{t('organisers.faq')}</h2>
					<dl className="grid gap-x-12 gap-y-7 md:grid-cols-2">
						{faq.map((key) => (
							<div key={key} className="flex flex-col gap-1.5">
								<dt className="font-bold">{t(`organisers.${kind}.faq.${key}.q`)}</dt>
								<dd className="text-sm leading-relaxed text-subtle-foreground">{t(`organisers.${kind}.faq.${key}.a`)}</dd>
							</div>
						))}
					</dl>
					<div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
						<Link to={docs} className="text-primary hover:underline">{t('organisers.docs')}</Link>
						{kind === 'tournaments' && (
							<Link to={`${localizedPath('home', i18n.language)}#cenik`} className="text-primary hover:underline">{t('organisers.pricing')}</Link>
						)}
					</div>
				</section>

				<section className="flex flex-col items-center gap-4 rounded-2xl bg-navy px-6 py-10 text-center">
					<h2 className="text-2xl font-extrabold text-white">{t(`organisers.${kind}.closing.title`)}</h2>
					<p className="max-w-lg text-[15px] leading-relaxed text-white/70">{t(`organisers.${kind}.closing.text`)}</p>
					<Link to={start} className="flex h-12 items-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-brand-ink transition-opacity hover:opacity-90">
						{t(`organisers.${kind}.cta`)}
						<ArrowRight className="size-4" />
					</Link>
				</section>
			</div>
		</>
	);
}
