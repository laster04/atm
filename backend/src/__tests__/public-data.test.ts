import request from 'supertest';
import bcrypt from 'bcryptjs';
import type { Router } from 'express';
import app from '../app.js';
import prisma from '../config/database.js';
import gameRoutes from '../routes/games.js';
import gameStatisticRoutes from '../routes/gameStatistics.js';
import leagueRoutes from '../routes/leagues.js';
import playerRoutes from '../routes/players.js';
import registrationRoutes from '../routes/registrations.js';
import searchRoutes from '../routes/search.js';
import seasonRoutes from '../routes/seasons.js';
import teamRoutes from '../routes/teams.js';
import tournamentRoutes from '../routes/tournaments.js';

/**
 * No answer the public can read carries personal data: birth years, notes,
 * linked accounts, e-mail addresses, a team's chat link.
 *
 * The test walks every GET route that does not ask for a sign-in, and fails
 * when a route is missing from the list below - add a new one there.
 */

const stamp = Date.now();
const NOTE = `private-note-${stamp}`;
const CHAT = `https://chat.example/${stamp}`;
const TAG = `Leaktest${stamp}`;

let strangerToken: string;
let accountId: string;
/** Route pattern -> an address with something behind it. */
let routes: Record<string, string>;

/** Public, but opened by a secret or not about people. */
const ELSEWHERE = [
  '/api/registrations/status/:token',
  '/api/tournaments/:id/documents/:documentId/download',
];

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const account = async (label: string) =>
  prisma.user.create({
    data: {
      email: `${label}-leak-${stamp}@test.com`,
      password: await bcrypt.hash('password123', 4),
      name: label,
      emailVerified: true,
    },
  });

beforeAll(async () => {
  const [manager, holder, stranger] = await Promise.all([account('manager'), account('holder'), account('stranger')]);
  accountId = holder.id;
  strangerToken = (await request(app).post('/api/auth/login')
    .send({ email: stranger.email, password: 'password123' })).body.token;

  const person = { bornYear: 2011, note: NOTE, position: 'FORWARD' as const };
  const league = await prisma.league.create({ data: { name: `${TAG} league`, sportType: 'HOCKEY', managerId: manager.id } });
  const dates = { startDate: new Date('2026-01-01'), endDate: new Date('2027-12-31') };
  const season = await prisma.season.create({
    data: { name: `${TAG} season`, leagueId: league.id, status: 'ACTIVE', visibility: 'PUBLIC', ...dates },
  });
  const group = await prisma.seasonGroup.create({ data: { seasonId: season.id, name: 'East' } });
  const [home, away] = await Promise.all(['home', 'away'].map((side) => prisma.team.create({
    data: {
      name: `${TAG} ${side}`,
      managerId: manager.id,
      chatUrl: CHAT,
      seasonTeams: { create: { seasonId: season.id, groupId: group.id } },
      players: { create: { name: `${TAG} ${side} player`, number: 9, userId: holder.id, ...person } },
    },
    include: { players: true },
  })));
  const player = home.players[0];
  const game = await prisma.game.create({
    data: {
      seasonId: season.id, homeTeamId: home.id, awayTeamId: away.id, date: new Date('2026-03-01'),
      homeScore: 1, awayScore: 0, status: 'COMPLETED', confirmedAt: new Date(), round: 1,
    },
  });
  const statistic = await prisma.playerGameStatistic.create({ data: { gameId: game.id, playerId: player.id, goals: 1 } });
  await prisma.matchEvent.create({
    data: { gameId: game.id, teamId: home.id, playerId: player.id, type: 'GOAL', period: 1, minute: 5 },
  });

  const series = await prisma.tournamentSeries.create({ data: { name: `${TAG} cup`, sportType: 'HOCKEY', managerId: manager.id } });
  const tournament = await prisma.tournament.create({ data: { name: `${TAG} cup 2026`, seriesId: series.id } });
  const tGroup = await prisma.tournamentGroup.create({ data: { name: 'A', tournamentId: tournament.id } });
  const [tHome, tAway] = await Promise.all(['home', 'away'].map((side) => prisma.tournamentTeam.create({
    data: {
      name: `${TAG} cup ${side}`,
      tournamentId: tournament.id,
      groupTeams: { create: { groupId: tGroup.id } },
      players: { create: { name: `${TAG} cup ${side} player`, number: 9, ...person } },
    },
    include: { players: true },
  })));
  const tGame = await prisma.tournamentGame.create({
    data: {
      tournamentId: tournament.id, groupId: tGroup.id, phase: 'GROUP', homeTeamId: tHome.id, awayTeamId: tAway.id,
      homeScore: 1, awayScore: 0, status: 'COMPLETED',
    },
  });
  await prisma.tournamentGameStatistic.create({ data: { gameId: tGame.id, playerId: tHome.players[0].id, goals: 1 } });

  const [L, S, T, G, U] = [
    '/api/leagues', '/api/seasons', '/api/teams', '/api/games', '/api/tournaments',
  ];
  routes = {
    [`${L}/`]: `${L}`,
    [`${L}/:id`]: `${L}/${league.id}`,
    [`${S}/`]: `${S}`,
    [`${S}/league/:leagueId`]: `${S}/league/${league.id}`,
    [`${S}/:id`]: `${S}/${season.id}`,
    [`${S}/:id/standings`]: `${S}/${season.id}/standings`,
    [`${S}/:id/standings/by-group`]: `${S}/${season.id}/standings/by-group`,
    [`${S}/:id/standings/:teamId`]: `${S}/${season.id}/standings/${home.id}`,
    [`${S}/:id/archived-standings`]: `${S}/${season.id}/archived-standings`,
    [`${S}/:id/playoff`]: `${S}/${season.id}/playoff`,
    [`${S}/:seasonId/groups`]: `${S}/${season.id}/groups`,
    [`${T}/`]: `${T}?search=${TAG}`,
    [`${T}/season/:seasonId`]: `${T}/season/${season.id}`,
    [`${T}/:id`]: `${T}/${home.id}`,
    '/api/players/': `/api/players?search=${TAG}`,
    '/api/players/team/:teamId': `/api/players/team/${home.id}`,
    '/api/players/:id': `/api/players/${player.id}`,
    [`${G}/`]: `${G}?scope=all&seasonId=${season.id}`,
    [`${G}/season/:seasonId`]: `${G}/season/${season.id}`,
    [`${G}/:id/detail`]: `${G}/${game.id}/detail`,
    [`${G}/:id`]: `${G}/${game.id}`,
    [`${G}/:gameId/events`]: `${G}/${game.id}/events`,
    '/api/game-statistics/top': `/api/game-statistics/top?seasonId=${season.id}`,
    '/api/game-statistics/season/:seasonId/top': `/api/game-statistics/season/${season.id}/top`,
    '/api/game-statistics/season/:seasonId/team/:teamId': `/api/game-statistics/season/${season.id}/team/${home.id}`,
    '/api/game-statistics/season/:seasonId/archived': `/api/game-statistics/season/${season.id}/archived`,
    '/api/game-statistics/game/:gameId': `/api/game-statistics/game/${game.id}`,
    '/api/game-statistics/player/:playerId': `/api/game-statistics/player/${player.id}`,
    '/api/game-statistics/:id': `/api/game-statistics/${statistic.id}`,
    '/api/search/': `/api/search?q=${TAG}`,
    '/api/registrations/:kind(season|tournament)/:id': `/api/registrations/season/${season.id}`,
    [`${U}/series`]: `${U}/series`,
    [`${U}/series/:id`]: `${U}/series/${series.id}`,
    [`${U}/series/:seriesId/tournaments`]: `${U}/series/${series.id}/tournaments`,
    [`${U}/:id`]: `${U}/${tournament.id}`,
    [`${U}/:id/standings`]: `${U}/${tournament.id}/standings`,
    [`${U}/:tournamentId/scorers`]: `${U}/${tournament.id}/scorers`,
    [`${U}/:tournamentId/teams`]: `${U}/${tournament.id}/teams`,
    [`${U}/teams/:id`]: `${U}/teams/${tHome.id}`,
    [`${U}/teams/:teamId/players`]: `${U}/teams/${tHome.id}/players`,
    [`${U}/:tournamentId/groups`]: `${U}/${tournament.id}/groups`,
    [`${U}/groups/:id`]: `${U}/groups/${tGroup.id}`,
    [`${U}/:tournamentId/games`]: `${U}/${tournament.id}/games`,
    [`${U}/games/:id/detail`]: `${U}/games/${tGame.id}/detail`,
    [`${U}/games/:id`]: `${U}/games/${tGame.id}`,
    [`${U}/games/:id/statistics`]: `${U}/games/${tGame.id}/statistics`,
  };
});

afterAll(async () => {
  await prisma.game.deleteMany({ where: { season: { name: `${TAG} season` } } });
  await prisma.league.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.team.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.tournamentSeries.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: `-leak-${stamp}@test.com` } } });
  await prisma.$disconnect();
});

/** What of the fixture's personal data an answer gives away. */
const leaks = (text: string): string[] => [
  ...(/"bornYear"/.test(text) ? ['birth year'] : []),
  ...(text.includes(NOTE) ? ['note'] : []),
  ...(text.includes(CHAT) ? ['chat link'] : []),
  ...(text.includes(accountId) ? ['linked account'] : []),
  ...(text.includes(`-leak-${stamp}@test.com`) ? ['e-mail'] : []),
];

const walk = async (token?: string) => {
  const answers = await Promise.all(Object.entries(routes).map(async ([pattern, url]) => {
    const res = token ? await request(app).get(url).set(auth(token)) : await request(app).get(url);
    return { pattern, status: res.status, found: leaks(res.text) };
  }));
  return {
    failed: answers.filter((answer) => answer.status !== 200).map(({ pattern, status }) => `${status} ${pattern}`),
    leaking: answers.filter((answer) => answer.found.length > 0).map(({ pattern, found }) => `${pattern}: ${found.join(', ')}`),
  };
};

describe('what the public can read', () => {
  it('covers every GET route that needs no sign-in', () => {
    const mounted: [string, Router][] = [
      ['/api/leagues', leagueRoutes], ['/api/seasons', seasonRoutes], ['/api/teams', teamRoutes],
      ['/api/players', playerRoutes], ['/api/games', gameRoutes], ['/api/game-statistics', gameStatisticRoutes],
      ['/api/tournaments', tournamentRoutes], ['/api/search', searchRoutes], ['/api/registrations', registrationRoutes],
    ];
    type Layer = { route?: { path: string; methods: { get?: boolean }; stack: { name: string }[] } };
    const open = mounted.flatMap(([base, router]) =>
      (router.stack as unknown as Layer[])
        .filter(({ route }) => route?.methods.get && !route.stack.some((step) => step.name === 'authenticate'))
        .map(({ route }) => `${base}${route!.path}`));

    expect(open.length).toBeGreaterThan(40);
    expect(open.filter((pattern) => !routes[pattern] && !ELSEWHERE.includes(pattern))).toEqual([]);
  });

  it('carries no personal data for a visitor', async () => {
    expect(await walk()).toEqual({ failed: [], leaking: [] });
  });

  it('carries no more for someone signed in who runs none of it', async () => {
    expect(await walk(strangerToken)).toEqual({ failed: [], leaking: [] });
  });
});
