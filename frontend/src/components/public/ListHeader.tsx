import Crumbs from './Crumbs';
import type { Crumb } from './PublicHero';

interface ListHeaderProps {
	title: string;
	subtitle?: string;
	crumbs: Crumb[];
}

/** The top of a public list: low and without a photograph, so the list itself starts on the first screen. */
export default function ListHeader({ title, subtitle, crumbs }: ListHeaderProps) {
	return (
		<section className="bg-navy text-white">
			<div className="mx-auto flex max-w-[1600px] flex-col gap-1.5 px-4 pb-5 pt-2 sm:px-8 sm:pb-7 sm:pt-5">
				<Crumbs crumbs={crumbs} />
				<h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:mt-2 sm:text-[34px]">{title}</h1>
				{subtitle && <p className="max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">{subtitle}</p>}
			</div>
		</section>
	);
}
