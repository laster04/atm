import type { Team } from '@types';
import TeamCrest from './TeamCrest';
import Crumbs from './Crumbs';
import ShareButton from './ShareButton';
import type { Crumb } from './PublicHero';

interface TeamHeroBandProps {
	team: Pick<Team, 'name' | 'logo' | 'primaryColor'>;
	subtitle?: React.ReactNode;
	crumbs?: Crumb[];
	/** Three at most — rank, points, goal record. */
	figures?: { label: string; value: React.ReactNode }[];
	children?: React.ReactNode;
}

/**
 * A team's own colour carries its page, the way the manager shells do: no
 * photograph, just the colour, the crest and the numbers that matter.
 *
 * Team colours are user-chosen and can be pale, so the band keeps white ink and
 * darkens the colour underneath rather than trusting it to be dark enough.
 */
export default function TeamHeroBand({ team, subtitle, crumbs, figures, children }: TeamHeroBandProps) {
	const color = team.primaryColor || '#0F172A';

	return (
		<section className="relative overflow-hidden" style={{ backgroundColor: color }}>
			<div className="absolute inset-0 bg-navy/35" aria-hidden />
			<div className="relative mx-auto flex max-w-[1600px] flex-col gap-4 px-4 pb-4 pt-4 sm:px-8 sm:pb-6 sm:pt-5">
				{crumbs && crumbs.length > 0 && <Crumbs crumbs={crumbs} />}

				<div className="flex flex-col gap-4 md:flex-row md:items-center">
					<div className="flex min-w-0 flex-1 items-center gap-3.5 sm:gap-5">
						<span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-lg sm:size-20">
							<TeamCrest team={team} size={44} className="sm:!size-14" />
						</span>
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-white [overflow-wrap:anywhere] sm:text-[36px]">
								{team.name}
							</h1>
							{subtitle && <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/90">{subtitle}</div>}
						</div>
						<ShareButton title={team.name} />
					</div>

					{figures && figures.length > 0 && (
						<dl className="grid auto-cols-fr grid-flow-col gap-2 sm:gap-3">
							{figures.map((figure) => (
								<div key={figure.label} className="flex flex-col gap-0.5 rounded-xl bg-black/20 px-3 py-2 sm:min-w-24 sm:px-4 sm:py-3">
									<dt className="text-xs text-white/90">{figure.label}</dt>
									<dd className="text-lg font-extrabold leading-tight text-white sm:text-2xl">{figure.value}</dd>
								</div>
							))}
						</dl>
					)}
				</div>

				{children}
			</div>
		</section>
	);
}
