import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { LEGAL_CHANGE_FROM, LEGAL_EDITS, legalChangeState } from '@/content/legalChange';
import { formatLongDate } from '@/utils/date';
import PublicHero from './PublicHero';

type Section = {
	title: string;
	paragraphs?: string[];
	items?: string[];
	after?: string;
};

/**
 * A legal text (privacy policy, terms of service) kept in the locale files as
 * `<ns>.title`, `subtitle`, `updated` and numbered `sections`, so every
 * language gets the same page. A change that is announced but not in force yet
 * is shown above the text (content/legalChange.ts).
 */
export default function LegalDocument({ ns }: { ns: 'privacy' | 'terms' }) {
	const { t, i18n } = useTranslation();
	useDocumentTitle([t(`${ns}.title`)]);

	const change = legalChangeState();
	const date = LEGAL_CHANGE_FROM ? formatLongDate(LEGAL_CHANGE_FROM, i18n.language) : '';
	const edits = LEGAL_EDITS[ns].map((edit) => ({ ...edit, text: t(`${ns}.change.texts.${edit.key}`) }));

	const sections = structuredClone(t(`${ns}.sections`, { returnObjects: true }) as Section[]);
	if (change === 'inForce') {
		for (const { section, list, at, added, text } of edits) sections[section][list]?.splice(at, added ? 0 : 1, text);
	}

	return (
		<>
			<PublicHero
				kicker={t('public.hero.kicker')}
				title={t(`${ns}.title`)}
				subtitle={t(`${ns}.subtitle`)}
				crumbs={[{ label: t('public.nav.home'), to: '/' }, { label: t(`${ns}.title`) }]}
			/>

			<div className="mx-auto flex max-w-[800px] flex-col gap-8 px-4 py-10 sm:px-8">
				{change === 'announced' && (
					<aside className="flex flex-col gap-4 rounded-2xl border border-brand/50 bg-brand/10 p-5">
						<h2 className="text-lg font-extrabold">{t(`${ns}.change.title`, { date })}</h2>
						<p className="text-[15px] leading-relaxed">{t(`${ns}.change.intro`)}</p>
						{edits.map(({ key, section, added, text }) => (
							<div key={key} className="flex flex-col gap-1">
								<h3 className="text-sm font-bold">{t(added ? 'legal.change.added' : 'legal.change.replaced', { number: section + 1 })}</h3>
								<p className="text-[15px] leading-relaxed">{text}</p>
							</div>
						))}
					</aside>
				)}

				<p className="text-sm text-muted-foreground">
					{change === 'inForce' ? t(`${ns}.change.updated`, { date }) : t(`${ns}.updated`)}
				</p>

				{sections.map((section, index) => (
					<section key={section.title} className="flex flex-col gap-3">
						<h2 className="text-xl font-extrabold">
							{index + 1}. {section.title}
						</h2>
						{section.paragraphs?.map((paragraph) => (
							<p key={paragraph} className="text-[15px] leading-relaxed">{paragraph}</p>
						))}
						{section.items && (
							<ul className="flex list-disc flex-col gap-2 pl-5 text-[15px] leading-relaxed">
								{section.items.map((item) => <li key={item}>{item}</li>)}
							</ul>
						)}
						{section.after && <p className="text-[15px] leading-relaxed">{section.after}</p>}
					</section>
				))}

				<Link
					to="/contact"
					className="flex h-11 items-center self-start rounded-xl bg-navy px-5 text-sm font-bold text-white transition-opacity hover:opacity-90"
				>
					{t('public.nav.contact')}
				</Link>
			</div>
		</>
	);
}
