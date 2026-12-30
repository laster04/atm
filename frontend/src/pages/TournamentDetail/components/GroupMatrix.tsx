import { Link } from 'react-router-dom';
import type { Tournament, TournamentGame, TournamentTeam } from '@types';
import { Td, Th, TableShell, HeadRow } from '@/components/public';
import { isPlayed } from './shared';
import { tournamentGamePath } from '@/utils/addresses';

interface GroupMatrixProps {
	teams: TournamentTeam[];
	games: TournamentGame[];
	tournament: Tournament;
	teamLabel: string;
}

/**
 * Every pairing of a group at once: a row's results read left to right, from
 * that team's side. Each pair plays once, so the reverse cell mirrors the same
 * game with the score turned round.
 */
export default function GroupMatrix({ teams, games, tournament, teamLabel }: GroupMatrixProps) {
	const cell = (rowId: string, colId: string): { score: string; won: boolean; game: TournamentGame } | null => {
		const direct = games.find((game) => game.homeTeamId === rowId && game.awayTeamId === colId && isPlayed(game));
		if (direct) return { score: `${direct.homeScore}:${direct.awayScore}`, won: direct.homeScore! > direct.awayScore!, game: direct };
		const reverse = games.find((game) => game.homeTeamId === colId && game.awayTeamId === rowId && isPlayed(game));
		if (reverse) return { score: `${reverse.awayScore}:${reverse.homeScore}`, won: reverse.awayScore! > reverse.homeScore!, game: reverse };
		return null;
	};

	return (
		<TableShell minWidth={Math.max(560, 200 + teams.length * 84)}>
			<thead>
				<HeadRow>
					<Th className="w-10 text-center">#</Th>
					<Th className="text-left">{teamLabel}</Th>
					{teams.map((team) => (
						<Th key={team.id} className="whitespace-nowrap text-center">
							{team.name}
						</Th>
					))}
				</HeadRow>
			</thead>
			<tbody>
				{teams.map((row, index) => (
					<tr key={row.id} className="border-t border-border-subtle">
						<Td className="text-center text-muted-foreground">{index + 1}</Td>
						<Td className="whitespace-nowrap text-left font-bold">{row.name}</Td>
						{teams.map((col) => {
							if (col.id === row.id) {
								return (
									<Td key={col.id} className="bg-muted text-center text-muted-foreground">
										—
									</Td>
								);
							}
							const result = cell(row.id, col.id);
							return (
								<Td
									key={col.id}
									className={`text-center tabular-nums ${
										result?.won ? 'font-semibold text-foreground' : 'text-muted-foreground'
									}`}
								>
									{result ? (
										<Link to={tournamentGamePath(result.game, tournament)} className="hover:text-primary hover:underline">{result.score}</Link>
									) : ''}
								</Td>
							);
						})}
					</tr>
				))}
			</tbody>
		</TableShell>
	);
}
