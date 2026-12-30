import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Edit, ArrowRightLeft, Trash2, Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { playerApi, gameStatisticApi, seasonApi, teamApi, gameApi } from '@/services/api';
import { Button } from '@components/base/button';
import { Card, CardContent, CardHeader, CardTitle } from '@components/base/card';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@components/base/table';
import { Checkbox } from '@components/base/checkbox';
import { Input } from '@components/base/input';
import { Badge } from '@components/base/badge';
import { formatGameDateTime } from '@/utils/date';
import type { Player, PlayerGameStatistic, Season, Team, Game } from '@types';
import PlayerFormModal, { type PlayerFormData } from '../components/players/PlayerFormModal';
import MovePlayerModal from '../components/players/MovePlayerModal';
import { positionLabel, positionsForSports, teamSports } from '@/utils/playerPositions';
import { profileFor } from '@/utils/sportProfiles';
import type { SportType, StatKey } from '@types';
import LogoImage from '@/components/LogoImage';
import { teamPath } from '@/utils/addresses';
import { nameForTitle } from '@/components/CookieConsent';

interface GameStatForm {
  gameId: string;
  game: Game;
  played: boolean;
  /** Only the numbers the team's sport keeps. */
  values: Partial<Record<StatKey, number>>;
  existingStatId?: string;
}

export default function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();

  const [player, setPlayer] = useState<Player | null>(null);
  const [statistics, setStatistics] = useState<PlayerGameStatistic[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(false);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);

  // Team games state
  const [teamGames, setTeamGames] = useState<GameStatForm[]>([]);
  const [savingGames, setSavingGames] = useState(false);

  useDocumentTitle([t('admin.tabs.player.title'), nameForTitle(player?.name)]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      playerApi.getById(id),
      gameStatisticApi.getByPlayer(id),
      seasonApi.getAll()
    ])
      .then(([playerRes, statsRes, seasonsRes]) => {
        setPlayer(playerRes.data);
        setStatistics(statsRes.data);
        setSeasons(seasonsRes.data);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [id]);

  // Load all teams when player is loaded (for move modal)
  useEffect(() => {
    if (!player?.team?.season?.id) return;
    // Load teams from all seasons for the move modal
    const loadTeams = async () => {
      const teamsPromises = seasons.map(s => teamApi.getBySeason(s.id));
      const results = await Promise.all(teamsPromises);
      const teams = results.flatMap(r => r.data);
      setAllTeams(teams);
    };
    if (seasons.length > 0) {
      loadTeams();
    }
  }, [player?.team?.season?.id, seasons]);

  // Load team games for the season
  useEffect(() => {
    if (!player?.team?.season?.id || !player?.teamId) return;

    const loadTeamGames = async () => {
      try {
        const gamesRes = await gameApi.getBySeason(player.team!.season!.id);
        const allGames = gamesRes.data;

        // Filter games where the player's team is home or away
        const teamGamesList = allGames.filter(
          (game) => game.homeTeamId === player.teamId || game.awayTeamId === player.teamId
        );

        // Create a map of existing statistics by gameId
        const statsMap = new Map<string, PlayerGameStatistic>();
        statistics.forEach((stat) => {
          if (stat.gameId) statsMap.set(stat.gameId, stat);
        });

        // Build form data for each game
        const gamesForms: GameStatForm[] = teamGamesList
          .sort((a, b) => {
            // Sort by date, games without date come last
            if (!a.date && !b.date) return 0;
            if (!a.date) return 1;
            if (!b.date) return -1;
            return new Date(a.date).getTime() - new Date(b.date).getTime();
          })
          .map((game) => {
            const existingStat = statsMap.get(game.id);
            return {
              gameId: game.id,
              game,
              played: !!existingStat,
              values: Object.fromEntries(
                profileFor(teamSports(player.team)[0] as SportType | undefined).stats
                  .map((key) => [key, existingStat?.[key] ?? 0])
              ),
              existingStatId: existingStat?.id,
            };
          });

        setTeamGames(gamesForms);
      } catch (error) {
        console.error('Failed to load team games:', error);
      }
    };

    loadTeamGames();
  }, [player?.team?.season?.id, player?.teamId, statistics]);

  const handleUpdatePlayer = async (data: PlayerFormData) => {
    if (!player) return;
    try {
      const res = await playerApi.update(player.id, data);
      setPlayer(res.data);
      setIsEditModalOpen(false);
    } catch (err) {
      console.error('Failed to update player:', err);
    }
  };

  const handleMovePlayer = async (playerId: string, targetTeamId: string) => {
    try {
      const res = await playerApi.move(playerId, targetTeamId);
      setPlayer(res.data);
      setIsMoveModalOpen(false);
    } catch (err) {
      console.error('Failed to move player:', err);
    }
  };

  const handleDeletePlayer = async () => {
    if (!player) return;
    if (!confirm(t('admin.confirm.deletePlayer'))) return;
    try {
      await playerApi.delete(player.id);
      navigate('/admin/players');
    } catch (err) {
      console.error('Failed to delete player:', err);
    }
  };

  // Update a single game stat field
  const updateGameStat = (
    gameId: string,
    field: keyof GameStatForm,
    value: boolean | number
  ) => {
    setTeamGames((prev) =>
      prev.map((stat) =>
        stat.gameId === gameId ? { ...stat, [field]: value } : stat
      )
    );
  };

  const updateGameValue = (gameId: string, key: StatKey, value: number) => {
    setTeamGames((prev) =>
      prev.map((stat) =>
        stat.gameId === gameId ? { ...stat, values: { ...stat.values, [key]: value } } : stat
      )
    );
  };

  // Save all game statistics
  const handleSaveGameStats = async () => {
    if (!player) return;

    setSavingGames(true);
    try {
      for (const stat of teamGames) {
        if (stat.played) {
          // Player participated - create or update
          if (stat.existingStatId) {
            await gameStatisticApi.update(stat.existingStatId, stat.values);
          } else {
            await gameStatisticApi.create(stat.gameId, { playerId: player.id, ...stat.values });
          }
        } else if (stat.existingStatId) {
          // Player didn't participate but has existing stat - delete it
          await gameStatisticApi.delete(stat.existingStatId);
        }
      }

      toast.success(t('gameStatistic.saveSuccess', 'Statistics saved successfully'));

      // Refresh statistics to get updated IDs
      const statsRes = await gameStatisticApi.getByPlayer(player.id);
      setStatistics(statsRes.data);
    } catch (error) {
      toast.error(t('gameStatistic.saveError', 'Failed to save statistics'));
    } finally {
      setSavingGames(false);
    }
  };

  // Get opponent team name for a game
  const getOpponent = (game: Game): string => {
    if (!player) return '';
    if (game.homeTeamId === player.teamId) {
      return game.awayTeam?.name ?? t('common.unknown', 'Unknown');
    }
    return game.homeTeam?.name ?? t('common.unknown', 'Unknown');
  };

  // Check if team is playing home
  const isHomeGame = (game: Game): boolean => {
    return game.homeTeamId === player?.teamId;
  };

  // Get game result display
  const getGameResult = (game: Game): { text: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' } | null => {
    if (game.status !== 'COMPLETED' || game.homeScore == null || game.awayScore == null) {
      return null;
    }
    const isHome = isHomeGame(game);
    const teamScore = isHome ? game.homeScore : game.awayScore;
    const opponentScore = isHome ? game.awayScore : game.homeScore;

    if (teamScore > opponentScore) {
      return { text: t('teamDetail.games.win', 'W'), variant: 'default' };
    } else if (teamScore < opponentScore) {
      return { text: t('teamDetail.games.loss', 'L'), variant: 'destructive' };
    }
    return { text: t('teamDetail.games.draw', 'D'), variant: 'secondary' };
  };

  if (loading && !player) {
    return (
      <div className="text-center py-8">{t('playerDetail.loading')}</div>
    );
  }

  if (!player) {
    return (
      <div className="text-center py-8">{t('playerDetail.notFound')}</div>
    );
  }

  // Totals of the numbers the team's sport keeps.
  const statKeys = profileFor(teamSports(player.team)[0] as SportType | undefined).stats;
  const gamesPlayed = statistics.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/admin/players')}>
            <ArrowLeft className="size-4 mr-2" />
            {t('admin.tabs.player.title')}
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setIsEditModalOpen(true)}>
            <Edit className="size-4 mr-2" />
            {t('common.edit')}
          </Button>
          <Button variant="outline" onClick={() => setIsMoveModalOpen(true)}>
            <ArrowRightLeft className="size-4 mr-2" />
            {t('admin.modal.movePlayer')}
          </Button>
          <Button variant="destructive" onClick={handleDeletePlayer}>
            <Trash2 className="size-4 mr-2" />
            {t('common.delete')}
          </Button>
        </div>
      </div>

      {/* Player Header Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            {player.number && (
              <div className="text-5xl font-bold text-gray-300">#{player.number}</div>
            )}
            <div>
              <h1 className="text-3xl font-bold">{player.name}</h1>
              {player.position && (
                <p className="text-lg text-muted-foreground">{positionLabel(t, player.position)}</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left column - Info and Stats */}
        <div className="lg:col-span-2 space-y-6">
          {/* Player Info */}
          <Card>
            <CardHeader>
              <CardTitle>{t('playerDetail.info.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">{t('playerDetail.info.name')}</p>
                  <p className="font-medium">{player.name}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{t('playerDetail.info.number')}</p>
                  <p className="font-medium">{player.number ?? '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{t('playerDetail.info.position')}</p>
                  <p className="font-medium">{positionLabel(t, player.position) || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{t('playerDetail.info.bornYear')}</p>
                  <p className="font-medium">{player.bornYear ?? '-'}</p>
                </div>
                {player.note && (
                  <div className="col-span-2">
                    <p className="text-sm text-muted-foreground">{t('playerDetail.info.note')}</p>
                    <p className="font-medium">{player.note}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Statistics */}
          <Card>
            <CardHeader>
              <CardTitle>{t('playerDetail.statistics.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Summary stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                <div className="bg-muted p-4 rounded-lg text-center">
                  <p className="text-2xl font-bold text-blue-600">{gamesPlayed}</p>
                  <p className="text-sm text-muted-foreground">{t('playerDetail.statistics.gamesPlayed')}</p>
                </div>
                {statKeys.map((key) => (
                  <div key={key} className="bg-muted p-4 rounded-lg text-center">
                    <p className="text-2xl font-bold">{statistics.reduce((sum, s) => sum + (s[key] || 0), 0)}</p>
                    <p className="text-sm text-muted-foreground">{t(`stats.long.${key}`)}</p>
                  </div>
                ))}
              </div>

              {/* Game by game stats */}
              {statistics.length > 0 ? (
                <div>
                  <h3 className="text-sm font-semibold text-muted-foreground mb-2">
                    {t('playerDetail.statistics.gameByGame')}
                  </h3>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('playerDetail.statistics.date')}</TableHead>
                        <TableHead>{t('playerDetail.statistics.game')}</TableHead>
                        {statKeys.map((key) => (
                          <TableHead key={key} className="text-center">{t(`stats.short.${key}`)}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {statistics.map((stat) => (
                        <TableRow key={stat.id}>
                          <TableCell className="text-muted-foreground">
                            {stat.game?.date ? formatGameDateTime(stat.game.date, i18n.language) : '-'}
                          </TableCell>
                          <TableCell>
                            <Link
                              to={`/team-management/game-statistic/${stat.game?.id}`}
                              className="hover:text-blue-600"
                            >
                              {stat.game?.homeTeam?.name} vs {stat.game?.awayTeam?.name}
                            </Link>
                          </TableCell>
                          {statKeys.map((key) => (
                            <TableCell key={key} className="text-center font-medium">{stat[key] ?? 0}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-4">
                  {t('playerDetail.statistics.noStatistics')}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Team Games - Edit Statistics */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{t('playerDetail.teamGames.title', 'Team Games')}</CardTitle>
                <Button onClick={handleSaveGameStats} disabled={savingGames} size="sm">
                  {savingGames ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  {t('common.save')}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {teamGames.length > 0 ? (
                <div className="space-y-2">
                  {teamGames.map((stat) => {
                    const result = getGameResult(stat.game);
                    return (
                      <div
                        key={stat.gameId}
                        className="flex items-center gap-3 py-3 px-3 border rounded-lg hover:bg-muted/50 transition-colors"
                      >
                        {/* Played checkbox */}
                        <Checkbox
                          id={`played-${stat.gameId}`}
                          checked={stat.played}
                          onCheckedChange={(checked) =>
                            updateGameStat(stat.gameId, 'played', !!checked)
                          }
                        />

                        {/* Game info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {isHomeGame(stat.game) ? 'vs' : '@'} {getOpponent(stat.game)}
                            </span>
                            {result && (
                              <Badge variant={result.variant} className="text-xs">
                                {result.text}
                              </Badge>
                            )}
                            {stat.game.status === 'SCHEDULED' && (
                              <Badge variant="outline" className="text-xs">
                                {t('admin.tabs.game.status.SCHEDULED', 'Scheduled')}
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {stat.game.date
                              ? formatGameDateTime(stat.game.date, i18n.language)
                              : t('admin.tabs.game.noDate', 'Date TBD')}
                            {stat.game.round && (
                              <span className="ml-2">
                                • {t('admin.tabs.game.round', { round: stat.game.round })}
                              </span>
                            )}
                          </div>
                          {stat.game.status === 'COMPLETED' && stat.game.homeScore != null && (
                            <div className="text-sm text-muted-foreground">
                              {stat.game.homeTeam?.name} {stat.game.homeScore} - {stat.game.awayScore} {stat.game.awayTeam?.name}
                            </div>
                          )}
                        </div>

                        {statKeys.map((key) => (
                          <div key={key} className="flex flex-col items-center">
                            <label className="text-xs text-muted-foreground mb-1">
                              {t(`stats.short.${key}`)}
                            </label>
                            <Input
                              type="number"
                              min={0}
                              step={key === 'penaltyMinutes' ? 2 : 1}
                              value={stat.values[key] ?? 0}
                              onChange={(e) =>
                                updateGameValue(stat.gameId, key, parseInt(e.target.value) || 0)
                              }
                              disabled={!stat.played}
                              className="w-16 text-center"
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-4">
                  {t('playerDetail.teamGames.noGames', 'No games scheduled for this team.')}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column - Team */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle>{t('playerDetail.team.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              {player.team ? (
                <Link
                  to={teamPath(player.team)}
                  className="block p-4 border rounded-lg hover:bg-muted transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <LogoImage
                      src={player.team.logo}
                      alt={player.team.name}
                      className="w-12 h-12 object-contain"
                      fallback={
                        <div className="w-12 h-12 bg-muted rounded-full flex items-center justify-center text-muted-foreground text-xl font-bold">
                          {player.team.name.charAt(0)}
                        </div>
                      }
                    />
                    <div>
                      <p className="font-bold text-lg">{player.team.name}</p>
                      {player.team.season && (
                        <p className="text-sm text-muted-foreground">{player.team.season.name}</p>
                      )}
                    </div>
                  </div>
                </Link>
              ) : (
                <p className="text-muted-foreground">-</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Modal */}
      {isEditModalOpen && (
        <PlayerFormModal
          player={player}
          positions={positionsForSports(teamSports(player.team))}
          onSubmit={handleUpdatePlayer}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}

      {/* Move Modal */}
      {isMoveModalOpen && player.team?.season?.id && (
        <MovePlayerModal
          player={player}
          teams={allTeams}
          seasons={seasons}
          currentSeasonId={player.team.season.id}
          onSubmit={handleMovePlayer}
          onClose={() => setIsMoveModalOpen(false)}
        />
      )}
    </div>
  );
}
