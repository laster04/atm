import { JSX, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { seasonApi, gameApi, gameStatisticApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import type { Season, Game, GroupTable, SeasonPlayoff, TopScorer } from '@/types';
import { mapArchivedPlayerStat } from '@/utils/archivedStats';
import { LIVE_REFRESH_MS, hasLiveGames } from '@/utils/liveTable';

import StandingsTable from './components/StandingsTable';
import ScheduleList from './components/ScheduleList';
import TeamsGrid from './components/TeamsGrid';
import { BarChart3, CalendarDays, Trophy, Users, LayoutGrid, Swords } from 'lucide-react';
import { formatSeasonDate } from '@/utils/date';
import { Panel, PublicHero, SectionTabs, SeasonStatusBadge, VisibilityBadge, type SectionTab } from '@/components/public';
import SeasonPlayoffBracket from '@/components/playoff/SeasonPlayoffBracket';
import RegistrationButton from '@/components/registrations/RegistrationButton';
import { seasonGameCount } from '@/utils/season';
import { strictest } from '@/utils/visibility';

import { StatsOverview } from "@/pages/SeasonDetail/components/StatsOverview.tsx";
import PlayersStatsTable from "@/pages/SeasonDetail/components/PlayersStatsTable.tsx";
import { profileFor } from "@/utils/sportProfiles";
import { leaguePath, seasonPath } from '@/utils/addresses';
import { useOwnAddress, useRecordId } from '@/hooks/useRecordAddress';
import { isGone, servedRecord } from '@/utils/servedRecord';

export enum TabSeasonDetailType {
  OVERVIEW = 'overview',
  STANDINGS = 'standings',
  PLAYOFF = 'playoff',
  SCHEDULE = 'schedule',
  TEAMS = 'teams',
  PLAYERS = 'players'
}

export default function SeasonDetailScreen() {
  const { id, missing } = useRecordId();
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || TabSeasonDetailType.OVERVIEW;

  const setActiveTab = (tab: TabSeasonDetailType) => {
    setSearchParams({ tab }, { replace: true });
  };
  const [season, setSeason] = useState(() => servedRecord<Season>(id));
  const [tables, setTables] = useState<GroupTable[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [topScorers, setTopScorers] = useState<TopScorer[]>([]);
  const [playoff, setPlayoff] = useState<SeasonPlayoff | null>(null);
  const [loading, setLoading] = useState(true);
  // The heading does not wait for the tables and games below it.
  const [below, setBelow] = useState<'loading' | 'ready' | 'failed'>('loading');

  useDocumentTitle([season?.league?.name, season?.name]);
  useOwnAddress(id, season && { id: season.id, path: seasonPath(season) });

  // The table shows where teams would finish if the games in progress ended now,
  // so while any are running it re-reads itself. A settled season polls nothing.
  // Flat view of every table, for the widgets that do not care about divisions.
  const standings = tables.flatMap((table) => table.standings);
  const hasLive = hasLiveGames(standings);
  useEffect(() => {
    if (!id || !hasLive) return;
    const timer = setInterval(() => {
      seasonApi.getStandingsByGroup(id)
        .then((res) => setTables(res.data))
        .catch((error) => console.error(error));
    }, LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [id, hasLive]);

  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        const seasonRes = await seasonApi.getById(id).catch((error) => {
          if (isGone(error)) setSeason(null);
          throw error;
        });
        setSeason(seasonRes.data);

        if (seasonRes.data.archivedAt) {
          // The play-off was frozen with the season, so its bracket still shows.
          const [standingsRes, playerStatsRes, playoffRes] = await Promise.all([
            seasonApi.getArchivedStandings(id),
            gameStatisticApi.getArchivedPlayerStats(id),
            seasonApi.getPlayoff(id)
          ]);
          setGames([]);
          // An archived season is one settled table: it was never divided at
          // the point it was frozen, and nothing in it is being played.
          setTables([{
            group: null,
            standings: standingsRes.data.map((row) => ({ ...row, inPlay: false, live: null })),
          }]);
          setTopScorers(playerStatsRes.data.slice(0, 20).map(mapArchivedPlayerStat));
          setPlayoff(playoffRes.data);
        } else {
          const [gamesRes, standingsRes, topScorersRes, playoffRes] = await Promise.all([
            gameApi.getBySeason(id),
            seasonApi.getStandingsByGroup(id),
            gameStatisticApi.getTopScorersBySeason(id, 20),
            seasonApi.getPlayoff(id)
          ]);
          // The links to the games are made from their season.
          setGames(gamesRes.data.map((game) => ({ ...game, season: seasonRes.data })));
          setTables(standingsRes.data);
          setTopScorers(topScorersRes.data);
          setPlayoff(playoffRes.data);
        }
        setBelow('ready');
      } catch (error) {
        console.error('Failed to fetch season data:', error);
        setBelow('failed');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const note = (text: string) => (
    <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8" role="status">
      {text}
    </div>
  );
  if (loading && !season && !missing) return note(t('seasonDetail.loading'));
  if (!season || missing) return note(t('seasonDetail.notFound'));

  const isArchived = !!season.archivedAt;

  const tabs: { id: TabSeasonDetailType; label: string; icon: JSX.Element; content: JSX.Element }[] = [
    { id: TabSeasonDetailType.OVERVIEW, label: t('seasonDetail.tabs.overview'), icon: <BarChart3 className="size-4" />, content: <StatsOverview seasonId={season.id} standings={standings} games={games} archived={isArchived} archivedGames={season.archivedGames} archivedGoals={season.archivedGoals} sport={season.league?.sportType} /> },
    { id: TabSeasonDetailType.STANDINGS, label: t('seasonDetail.tabs.standings'), icon: <Trophy className="size-4" />, content: <StandingsTable tables={tables} games={games} sport={season.league?.sportType} archived={isArchived} /> },
    // Only a season that has drawn its play-off gets the tab.
    ...(playoff ? [{ id: TabSeasonDetailType.PLAYOFF, label: t('playoff.title'), icon: <Swords className="size-4" />, content: <Panel flush title={t('playoff.title')}><SeasonPlayoffBracket playoff={playoff} /></Panel> }] : []),
    ...(isArchived ? [] : [{ id: TabSeasonDetailType.SCHEDULE, label: t('seasonDetail.tabs.schedule'), icon: <CalendarDays className="size-4" />, content: <ScheduleList games={games} sport={season.league?.sportType} /> }]),
    // A season with no teams (an archived one keeps none) gets no empty tab.
    ...(season.teams?.length ? [{ id: TabSeasonDetailType.TEAMS, label: t('seasonDetail.tabs.teams'), icon: <LayoutGrid className="size-4" />, content: <TeamsGrid teams={season.teams} /> }] : []),
    // A sport that keeps no player numbers (volleyball) has nothing to list here.
    ...(profileFor(season.league?.sportType).stats.length
      ? [{ id: TabSeasonDetailType.PLAYERS, label: t('seasonDetail.tabs.players'), icon: <Users className="size-4" />, content: <PlayersStatsTable topScorers={topScorers || []} sport={season.league?.sportType} /> }]
      : []),
  ];

  const sectionTabs: SectionTab<TabSeasonDetailType>[] = tabs.map(({ id, label, icon }) => ({ value: id, label, icon }));
  const current = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
  const teamCount = season._count?.seasonTeams ?? season._count?.teams ?? season.teams?.length ?? 0;

  return (
    <>
      {/* The league is what people look for; the season name is usually just its years. */}
      <PublicHero
        title={season.league?.name ?? season.name}
        subtitle={season.league ? season.name : undefined}
        sport={season.league?.sportType}
        logo={season.league?.logo}
        actions={isArchived ? undefined : <RegistrationButton kind="season" id={season.id} />}
        badge={
          <>
            <SeasonStatusBadge status={season.status} archived={isArchived} />
            <VisibilityBadge visibility={strictest(season.league?.visibility, season.visibility)} />
          </>
        }
        crumbs={[
          { label: t('public.nav.home'), to: '/' },
          { label: t('public.seasons.title'), to: '/seasons' },
          ...(season.league ? [{ label: season.league.name, to: leaguePath(season.league) }] : []),
          { label: season.name },
        ]}
        meta={
          <>
            <span className="flex items-center gap-2">
              <CalendarDays className="size-4 text-brand" />
              {formatSeasonDate(season.startDate, i18n.language)} – {formatSeasonDate(season.endDate, i18n.language)}
            </span>
            <span className="flex items-center gap-2">
              <Users className="size-4 text-brand" />
              {t('public.teams.count', { count: teamCount })}
            </span>
            <span className="flex items-center gap-2">
              <Trophy className="size-4 text-brand" />
              {t('public.games.count', { count: isArchived ? seasonGameCount(season) : season._count?.games ?? games.length })}
            </span>
          </>
        }
      />

      {below !== 'ready' ? note(t(below === 'failed' ? 'common.loadFailed' : 'seasonDetail.loading')) : (
        <>
          <SectionTabs tabs={sectionTabs} value={current.id} onChange={setActiveTab} />

          <div className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 py-7 sm:px-8">
            {isArchived && (
              <div className="rounded-xl border border-warning-soft bg-warning-soft px-4 py-3 text-sm text-warning-strong">
                {t('seasonDetail.archivedNotice')}
              </div>
            )}
            {current.content}
          </div>
        </>
      )}
    </>
  );
}
