import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { EmptyState, TeamCrest } from '@/components/public';
import { teamPath } from '@/utils/addresses';
import { formatDateShort } from '@/utils/date';
import { byDate, isPast, isUndated } from '@/utils/form';
import type { Game, GroupTable, Team } from '@types';

interface TeamsGridProps {
	teams: Team[];
	tables: GroupTable[];
	games: Game[];
}

/** The season's teams in table order, each with its place and its next match. */
export default function TeamsGrid({ teams, tables, games }: TeamsGridProps) {
	const { t, i18n } = useTranslation();

	if (!teams || teams.length === 0) {
		return <EmptyState title={t('seasonDetail.teams.noTeams')} />;
	}

	const order = tables.flatMap((table) => table.standings);
	const place = (team: Team) => {
		const index = order.findIndex((row) => row.team.id === team.id);
		return index < 0 ? Infinity : index;
	};
	const sorted = [...teams].sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name, i18n.language));
	const programme = games.filter((game) => !isPast(game) && !isUndated(game)).sort(byDate);

	return (
		<div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border-subtle shadow-sm sm:grid-cols-2 xl:grid-cols-3">
			{sorted.map((team) => {
				const row = order[place(team)];
				const next = programme.find((game) => game.homeTeamId === team.id || game.awayTeamId === team.id);
				const line = [
					row && row.played > 0 && t('seasonDetail.teams.place', { rank: row.rank }),
					next ? t('seasonDetail.teams.next', { date: formatDateShort(next.date, i18n.language) }) : t('public.players.count', { count: team._count?.players ?? 0 }),
				].filter(Boolean).join(' · ');
				return (
					<Link key={team.id} to={teamPath(team)} className="flex min-h-[68px] items-center gap-3 bg-card px-4 py-3 transition-colors hover:bg-muted sm:px-5">
						<TeamCrest team={team} size={40} />
						<span className="flex min-w-0 flex-1 flex-col gap-0.5">
							<span className="font-bold leading-tight [overflow-wrap:anywhere]">{team.name}</span>
							<span className="text-[13px] text-subtle-foreground">{line}</span>
						</span>
						<ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
					</Link>
				);
			})}
			{/* An unfinished last row shows the card's own white, not the colour of the lines. */}
			{sorted.length % 2 === 1 && <span aria-hidden className="hidden bg-card sm:block xl:hidden" />}
			{Array.from({ length: (3 - (sorted.length % 3)) % 3 }, (_, index) => <span key={index} aria-hidden className="hidden bg-card xl:block" />)}
		</div>
	);
}
