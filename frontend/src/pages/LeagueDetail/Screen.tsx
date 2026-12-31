import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Trophy } from 'lucide-react';
import { leagueApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { SeasonStatus, type League } from '@types';
import { EmptyState, PublicHero, VisibilityBadge } from '@/components/public';
import SeasonCard from '@/pages/Seasons/components/SeasonCard';
import { leaguePath } from '@/utils/addresses';
import { useOwnAddress, useRecordId } from '@/hooks/useRecordAddress';
import { isGone, servedRecord } from '@/utils/servedRecord';

export default function LeagueDetailScreen() {
  const { id, missing } = useRecordId();
  const { t } = useTranslation();
  const [league, setLeague] = useState(() => servedRecord<League>(id));
  const [loading, setLoading] = useState(true);

  useDocumentTitle([league?.name]);
  useOwnAddress(id, league && { id: league.id, path: leaguePath(league) });

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    leagueApi.getById(id)
      .then((res) => setLeague(res.data))
      .catch((error) => {
        console.error('Failed to fetch league data:', error);
        if (isGone(error)) setLeague(null);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading && !league && !missing) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8">
        {t('leagueDetail.loading')}
      </div>
    );
  }

  if (!league || missing) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8">
        {t('leagueDetail.notFound')}
      </div>
    );
  }

  // Newest first: a league page opens on what is being played, not its history.
  const seasons = [...(league.seasons ?? [])].sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
  );
  const active = seasons.filter((season) => season.status === SeasonStatus.ACTIVE).length;

  return (
    <>
      <PublicHero
        title={league.name}
        subtitle={league.description || undefined}
        sport={league.sportType}
        logo={league.logo}
        crumbs={[
          { label: t('public.nav.home'), to: '/' },
          { label: t('public.nav.leagues'), to: '/leagues' },
          { label: league.name },
        ]}
        badge={
          <>
            <span className="rounded-full bg-brand/15 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-brand">
              {t(`sports.${league.sportType}`)}
            </span>
            <VisibilityBadge visibility={league.visibility} />
          </>
        }
        meta={
          <>
            <span className="flex items-center gap-2">
              <CalendarDays className="size-4 text-brand" />
              {t('public.leagues.seasonCount', { count: seasons.length })}
            </span>
            {active > 0 && (
              <span className="flex items-center gap-2">
                <Trophy className="size-4 text-brand" />
                {t('public.leagues.activeCount', { count: active })}
              </span>
            )}
          </>
        }
      />

      <div className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 py-7 sm:px-8">
        <h2 className="text-xl font-extrabold tracking-tight">{t('leagueDetail.seasons')}</h2>
        {seasons.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="size-7" />}
            title={t('leagueDetail.noSeasons')}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {seasons.map((season) => (
              <SeasonCard key={season.id} season={{ ...season, league }} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
