import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useAuth } from '@/context/AuthContext';
import { gameStatisticApi, playerApi, seasonApi, teamApi } from '@/services/api';
import type { Player, Standing, Team, TopScorer } from '@types';
import { EmptyState } from '@/components/public';
import TeamHeroBand from '@/components/public/TeamHeroBand';
import RosterTable from './components/RosterTable';
import NextMatch from './components/NextMatch';
import TeamGames from './components/TeamGames';
import { byDate, byDateDesc, isPast, isUndated } from '@/utils/form';
import { seasonPath, teamPath } from '@/utils/addresses';
import { useOwnAddress, useRecordId } from '@/hooks/useRecordAddress';

export default function TeamDetailScreen() {
  const { id, missing } = useRecordId();
  const { t } = useTranslation();
  const { canManageTeam } = useAuth();

  const [team, setTeam] = useState<Team | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [topScorers, setTopScorers] = useState<TopScorer[]>([]);
  const [standing, setStanding] = useState<Standing | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentTitle([team?.season?.league?.name, team?.season?.name, team?.name]);
  useOwnAddress(id, team && { id: team.id, path: teamPath(team) });

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([teamApi.getById(id), playerApi.getByTeam(id)])
      .then(([teamRes, playersRes]) => {
        setTeam(teamRes.data);
        setPlayers(playersRes.data);
      })
      .catch((error) => console.error(error))
      .finally(() => setLoading(false));
  }, [id]);

  // The team's own row in the table gives the page its rank, points and record;
  // a team outside a season simply has none.
  useEffect(() => {
    if (!team?.season) return;
    gameStatisticApi.getScorersBySeasonAndTeam(team.season.id, team.id)
      .then((res) => setTopScorers(res.data))
      .catch((error) => console.error(error));
    seasonApi.getTeamStanding(team.season.id, team.id)
      .then((res) => setStanding(res.data))
      .catch((error) => console.error(error));
  }, [team]);

  if (loading && !team && !missing) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8">
        {t('teamDetail.loading')}
      </div>
    );
  }

  if (!team || missing) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8">
        {t('teamDetail.notFound')}
      </div>
    );
  }

  const games = team.games || [];
  const sport = team.season?.league?.sportType ?? (team.sportTypes?.length === 1 ? team.sportTypes[0] : undefined);
  const past = games.filter(isPast).sort(byDateDesc);
  const undated = games.filter(isUndated).length;
  const [next, ...later] = games.filter((game) => !isPast(game) && !isUndated(game)).sort(byDate);

  const figures = standing
    ? [
        { label: t('teamDetail.figures.rank'), value: `${standing.rank}.` },
        { label: t('teamDetail.figures.points'), value: standing.points },
        { label: t('teamDetail.figures.record'), value: `${standing.goalsFor}:${standing.goalsAgainst}` },
      ]
    : undefined;

  return (
    <>
      <TeamHeroBand
        team={team}
        crumbs={[
          { label: t('public.nav.home'), to: '/' },
          ...(team.season
            ? [
                { label: t('public.seasons.title'), to: '/seasons' },
                { label: team.season.name, to: seasonPath(team.season) },
              ]
            : [{ label: t('public.teams.title'), to: '/teams' }]),
          { label: team.name },
        ]}
        subtitle={
          <>
            {team.season && (
              <Link to={seasonPath(team.season)} className="inline-flex min-h-8 items-center underline decoration-white/50 underline-offset-2 hover:decoration-white">
                {[team.season.league?.name, team.season.name].filter(Boolean).join(' · ')}
              </Link>
            )}
            {team.manager && <span className="hidden sm:inline">{t('teamDetail.manager', { name: team.manager.name })}</span>}
          </>
        }
        figures={figures}
      />

      <div className="mx-auto flex max-w-[1600px] flex-col gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-8 sm:py-6">
        {/* Inviting a manager lives in team management, next to the rest of
            running the team; the public page only points there. */}
        {canManageTeam(team.managerId) && (
          <Link
            to={`/team-management/${team.id}`}
            className="flex h-11 items-center self-start rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            {t('teamDetail.manageTeam')}
          </Link>
        )}

        <div className="grid items-start gap-3.5 sm:gap-5 lg:grid-cols-2">
          {games.length === 0 ? (
            <EmptyState title={t('teamDetail.games.none')} />
          ) : (
            <div className="flex min-w-0 flex-col gap-3.5 sm:gap-5">
              {next && <NextMatch game={next} teamId={team.id} />}
              {past.length > 0 && <TeamGames title={t('public.games.scope.results')} games={past} teamId={team.id} />}
              {(later.length > 0 || undated > 0) && (
                <TeamGames
                  title={t('teamDetail.games.later')}
                  games={later}
                  teamId={team.id}
                  note={undated > 0 ? t('teamDetail.games.undated', { count: undated }) : undefined}
                />
              )}
            </div>
          )}

          <RosterTable
            team={team}
            topScorers={topScorers}
            players={players.length > 0 ? players : team.players || []}
            sport={sport}
          />
        </div>
      </div>
    </>
  );
}
