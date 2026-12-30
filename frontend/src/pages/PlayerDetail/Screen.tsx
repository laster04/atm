import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { playerApi, gameStatisticApi } from '@/services/api';
import type { Player, PlayerGameStatistic } from '@types';
import { PlayerHeroBand } from '@/components/public';
import { nameForTitle } from '@/components/CookieConsent';
import PlayerInfo from './components/PlayerInfo';
import PlayerStatistics from './components/PlayerStatistics';
import PlayerTeam from './components/PlayerTeam';
import { playerPath, teamPath } from '@/utils/addresses';
import { useOwnAddress, useRecordId } from '@/hooks/useRecordAddress';

export default function PlayerDetailScreen() {
  const { id, missing } = useRecordId();
  const { t } = useTranslation();

  const [player, setPlayer] = useState<Player | null>(null);
  const [statistics, setStatistics] = useState<PlayerGameStatistic[]>([]);
  const [loading, setLoading] = useState(true);

  useDocumentTitle([nameForTitle(player?.name), player?.team?.name]);
  useOwnAddress(id, player && { id: player.id, path: playerPath(player, player.team) });

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([playerApi.getById(id), gameStatisticApi.getByPlayer(id)])
      .then(([playerRes, statsRes]) => {
        setPlayer(playerRes.data);
        setStatistics(statsRes.data);
      })
      .catch((error) => console.error(error))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading && !player && !missing) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8">
        {t('playerDetail.loading')}
      </div>
    );
  }

  if (!player || missing) {
    return (
      <div className="mx-auto max-w-[1600px] px-4 py-16 text-center text-muted-foreground sm:px-8">
        {t('playerDetail.notFound')}
      </div>
    );
  }

  return (
    <>
      <PlayerHeroBand
        player={player}
        crumbs={[
          { label: t('public.nav.home'), to: '/' },
          { label: t('public.players.title'), to: '/players' },
          ...(player.team ? [{ label: player.team.name, to: teamPath(player.team) }] : []),
          { label: player.name },
        ]}
      />

      <div className="mx-auto grid max-w-[1600px] gap-5 px-4 py-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <PlayerStatistics statistics={statistics} sport={player.team?.sportTypes?.[0]} />

        <div className="flex flex-col gap-5">
          <PlayerTeam player={player} />
          <PlayerInfo player={player} />
        </div>
      </div>
    </>
  );
}
