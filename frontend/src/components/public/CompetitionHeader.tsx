import LeagueLogo from '@/components/LeagueLogo';
import Crumbs from './Crumbs';
import ShareButton from './ShareButton';
import type { Crumb } from './PublicHero';

interface CompetitionHeaderProps {
	title: string;
	logo?: string | null;
	/** One line under the title: the sport, the season and the way to the others. */
	line?: React.ReactNode;
	badge?: React.ReactNode;
	crumbs: Crumb[];
	actions?: React.ReactNode;
}

/**
 * The top of a competition: low and without a photograph, so that on a phone
 * the next match is already on the first screen.
 */
export default function CompetitionHeader({ title, logo, line, badge, crumbs, actions }: CompetitionHeaderProps) {
	return (
		<section className="bg-navy text-white">
			<div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 pb-5 pt-3 sm:px-8 sm:pb-7 sm:pt-5">
				<Crumbs crumbs={crumbs} />
				<div className="flex items-center gap-3 sm:gap-5">
					<LeagueLogo name={title} logo={logo} className="size-[52px] rounded-2xl text-xl sm:size-[72px] sm:text-3xl" />
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<h1 className="text-[21px] font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-[34px]">{title}</h1>
						<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/80">{line}{badge}</div>
					</div>
					<ShareButton title={title} />
				</div>
				{actions}
			</div>
		</section>
	);
}
