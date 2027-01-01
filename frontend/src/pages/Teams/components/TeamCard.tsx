import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { PublicTeam } from '@types';
import { TeamCrest } from '@/components/public';
import { teamPath } from '@/utils/addresses';

/** One team of the directory: low, so that a phone shows more than a handful at once. */
export default function TeamCard({ team }: { team: PublicTeam }) {
	const { t } = useTranslation();

	return (
		<Link
			to={teamPath(team)}
			className="flex items-center gap-3.5 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-sm transition-shadow hover:shadow-md"
		>
			<TeamCrest team={team} size={44} />
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<h2 className="text-[17px] font-bold leading-tight">{team.name}</h2>
				<span className="text-[13px] text-subtle-foreground">
					{[team.season?.league?.name ?? t('public.teams.noLeague'), t('public.players.count', { count: team._count?.players ?? 0 })].join(' · ')}
				</span>
			</span>
			<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
		</Link>
	);
}
