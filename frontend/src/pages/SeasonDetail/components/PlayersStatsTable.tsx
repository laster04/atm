import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, PlayerTable } from '@/components/public';
import { profileFor } from '@/utils/sportProfiles';
import type { SportType, TopScorer } from '@types';
import TeamSelect from './TeamSelect';

interface PlayersStatsTableProps {
	topScorers: TopScorer[];
	sport?: SportType;
	/** The first five only, for the overview. */
	compact?: boolean;
	action?: React.ReactNode;
}

const STEP = 20;

/** The season's best players, all of them or one team's. */
export default function PlayersStatsTable({ topScorers, sport, compact = false, action }: PlayersStatsTableProps) {
	const { t } = useTranslation();
	const [teamId, setTeamId] = useState('');
	const [count, setCount] = useState(compact ? 5 : STEP);

	if (profileFor(sport).stats.length === 0) return <EmptyState title={t('stats.none')} />;
	if (topScorers.length === 0) return <EmptyState title={t('seasonDetail.playersStats.noStats')} />;

	const teams = new Map(topScorers.flatMap(({ player }) => (player.team ? [[player.team.id, player.team] as const] : [])));
	const shown = teamId ? topScorers.filter(({ player }) => player.team?.id === teamId) : topScorers;

	return (
		<div className="flex flex-col gap-3.5">
			{!compact && teams.size > 1 && (
				<TeamSelect teams={[...teams.values()]} value={teamId} onChange={(team) => { setTeamId(team); setCount(STEP); }} />
			)}
			<PlayerTable
				title={t('seasonDetail.playersStats.title')}
				rows={shown.slice(0, count)}
				sport={sport}
				compact={compact}
				action={action}
				onMore={!compact && shown.length > count ? () => setCount((value) => value + STEP) : undefined}
			/>
		</div>
	);
}
