import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Crumb } from './PublicHero';

/** The way back up, on a dark band. A phone has no room for it above the heading. */
export default function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
	return (
		<nav className="hidden flex-wrap items-center gap-1.5 text-xs text-white/70 sm:flex">
			{crumbs.map((crumb, index) => (
				<span key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
					{crumb.to ? <Link to={crumb.to} className="hover:text-white">{crumb.label}</Link> : <span className="text-white/90">{crumb.label}</span>}
					{index < crumbs.length - 1 && <ChevronRight className="size-3" aria-hidden />}
				</span>
			))}
		</nav>
	);
}
