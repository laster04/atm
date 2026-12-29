import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../app.js';
import prisma from '../config/database.js';
import { settleOverdueClaims } from '../services/games/resultClaims.js';

const stamp = Date.now();

let adminToken: string;
let homeToken: string;
let awayToken: string;
let seasonId: string;
let homeTeamId: string;
let awayTeamId: string;

const as = (token: string) => ({ Authorization: `Bearer ${token}` });

async function userToken(label: string, role: 'ADMIN' | 'USER' = 'USER'): Promise<{ id: string; token: string }> {
  const email = `claims-${label}-${stamp}@test.com`;
  const user = await prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash('password123', 10),
      name: `Claims ${label}`,
      role,
      active: true,
      emailVerified: true,
    },
  });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  return { id: user.id, token: login.body.token };
}

async function newGame(date = '2026-04-01T18:00:00.000Z', inSeason = seasonId): Promise<string> {
  const res = await request(app).post(`/api/games/season/${inSeason}`).set(as(adminToken))
    .send({ homeTeamId, awayTeamId, date });
  return res.body.id;
}

const claim = (gameId: string, teamId: string, token: string, homeScore: number, awayScore: number) =>
  request(app).put(`/api/games/${gameId}/result-claims/${teamId}`).set(as(token)).send({ homeScore, awayScore });

beforeAll(async () => {
  adminToken = (await userToken('admin', 'ADMIN')).token;
  const homeManager = await userToken('home');
  const awayManager = await userToken('away');
  homeToken = homeManager.token;
  awayToken = awayManager.token;

  const league = await request(app).post('/api/leagues').set(as(adminToken))
    .send({ name: `Claims League ${stamp}`, sportType: 'HOCKEY' });
  const season = await request(app).post('/api/seasons').set(as(adminToken))
    .send({ name: `Claims Season ${stamp}`, leagueId: league.body.id, startDate: '2026-01-01', endDate: '2026-06-30' });
  seasonId = season.body.id;

  const home = await request(app).post(`/api/teams/season/${seasonId}`).set(as(adminToken))
    .send({ name: `Claims Home ${stamp}` });
  homeTeamId = home.body.id;
  const away = await request(app).post(`/api/teams/season/${seasonId}`).set(as(adminToken))
    .send({ name: `Claims Away ${stamp}` });
  awayTeamId = away.body.id;

  await prisma.team.update({ where: { id: homeTeamId }, data: { managerId: homeManager.id } });
  await prisma.team.update({ where: { id: awayTeamId }, data: { managerId: awayManager.id } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('teams reporting the result of a game', () => {
  it('confirms the game once both teams report the same score', async () => {
    const gameId = await newGame();

    const first = await claim(gameId, homeTeamId, homeToken, 4, 2);
    expect(first.status).toBe(200);
    expect(first.body.outcome).toBe('WAITING');

    // The other side learns that a score is in, but not what it is.
    const peek = await request(app).get(`/api/games/${gameId}/result-claims`).set(as(awayToken));
    expect(peek.status).toBe(200);
    expect(peek.body.claims).toEqual([
      expect.objectContaining({ teamId: homeTeamId, submitted: true, homeScore: null, awayScore: null }),
    ]);

    const second = await claim(gameId, awayTeamId, awayToken, 4, 2);
    expect(second.status).toBe(200);
    expect(second.body.outcome).toBe('CONFIRMED');

    const game = await prisma.game.findUniqueOrThrow({ where: { id: gameId } });
    expect(game.status).toBe('COMPLETED');
    expect(game.homeScore).toBe(4);
    expect(game.awayScore).toBe(2);
    expect(game.confirmedAt).not.toBeNull();

    const trail = await prisma.auditLog.findMany({ where: { entityType: 'Game', entityId: gameId } });
    expect(trail.map(entry => entry.action)).toContain('AUTO_CONFIRM');

    // A confirmed game takes no more claims until it is reopened.
    const late = await claim(gameId, homeTeamId, homeToken, 5, 2);
    expect(late.status).toBe(409);
    expect(late.body.block).toBe('CONFIRMED');
  });

  it('leaves the game open when the scores differ, until one side corrects it', async () => {
    const gameId = await newGame();

    await claim(gameId, homeTeamId, homeToken, 3, 1);
    const differ = await claim(gameId, awayTeamId, awayToken, 3, 2);
    expect(differ.body.outcome).toBe('DISAGREE');
    // Both scores are now shown to both sides, so a typo can be spotted.
    expect(differ.body.claims).toHaveLength(2);
    expect(differ.body.claims.every((c: { homeScore: number | null }) => c.homeScore !== null)).toBe(true);

    let game = await prisma.game.findUniqueOrThrow({ where: { id: gameId } });
    expect(game.confirmedAt).toBeNull();
    expect(game.homeScore).toBeNull();

    const fixed = await claim(gameId, awayTeamId, awayToken, 3, 1);
    expect(fixed.body.outcome).toBe('CONFIRMED');
    game = await prisma.game.findUniqueOrThrow({ where: { id: gameId } });
    expect(game.confirmedAt).not.toBeNull();
  });

  it('lets a team report only for itself', async () => {
    const gameId = await newGame();
    const res = await claim(gameId, awayTeamId, homeToken, 1, 0);
    expect(res.status).toBe(403);
  });

  it('refuses a result for a game that has not started', async () => {
    const gameId = await newGame('2099-01-01T18:00:00.000Z');
    const res = await claim(gameId, homeTeamId, homeToken, 1, 0);
    expect(res.status).toBe(409);
    expect(res.body.block).toBe('NOT_PLAYED_YET');
  });

  it('refuses a score that is not a whole number from 0', async () => {
    const gameId = await newGame();
    const res = await claim(gameId, homeTeamId, homeToken, -1, 0);
    expect(res.status).toBe(400);
  });

  it('does not overwrite a different score already on the game', async () => {
    const gameId = await newGame();
    await request(app).put(`/api/games/${gameId}`).set(as(adminToken))
      .send({ homeScore: 2, awayScore: 2, status: 'COMPLETED' });

    await claim(gameId, homeTeamId, homeToken, 3, 2);
    const res = await claim(gameId, awayTeamId, awayToken, 3, 2);
    expect(res.body.outcome).toBe('CONFLICTS_WITH_GAME');

    const game = await prisma.game.findUniqueOrThrow({ where: { id: gameId } });
    expect(game.homeScore).toBe(2);
    expect(game.confirmedAt).toBeNull();
  });

  it('only records agreement when the season leaves confirming to its manager', async () => {
    const off = await request(app).put(`/api/seasons/${seasonId}`).set(as(adminToken))
      .send({ autoConfirmAgreed: false });
    expect(off.status).toBe(200);
    expect(off.body.autoConfirmAgreed).toBe(false);

    try {
      const gameId = await newGame();
      await claim(gameId, homeTeamId, homeToken, 1, 0);
      const res = await claim(gameId, awayTeamId, awayToken, 1, 0);
      expect(res.body.outcome).toBe('AGREED');

      const game = await prisma.game.findUniqueOrThrow({ where: { id: gameId } });
      expect(game.confirmedAt).toBeNull();

      // The season manager sees the agreement in the season's list.
      const list = await request(app).get(`/api/games/season/${seasonId}/result-claims`).set(as(adminToken));
      expect(list.status).toBe(200);
      expect(list.body).toEqual(expect.arrayContaining([
        expect.objectContaining({ gameId, state: 'AGREED' }),
      ]));
    } finally {
      await request(app).put(`/api/seasons/${seasonId}`).set(as(adminToken)).send({ autoConfirmAgreed: true });
    }
  });

  it('keeps the season list to the season manager', async () => {
    const res = await request(app).get(`/api/games/season/${seasonId}/result-claims`).set(as(homeToken));
    expect(res.status).toBe(403);
  });

  it('does not take claims in volleyball, whose table needs sets', async () => {
    const league = await request(app).post('/api/leagues').set(as(adminToken))
      .send({ name: `Claims Volley ${stamp}`, sportType: 'VOLLEYBALL' });
    const season = await request(app).post('/api/seasons').set(as(adminToken))
      .send({ name: `Claims Volley Season ${stamp}`, leagueId: league.body.id, startDate: '2026-01-01', endDate: '2026-06-30' });
    await prisma.seasonTeam.createMany({
      data: [{ seasonId: season.body.id, teamId: homeTeamId }, { seasonId: season.body.id, teamId: awayTeamId }],
    });
    const gameId = await newGame('2026-04-01T18:00:00.000Z', season.body.id);

    const res = await claim(gameId, homeTeamId, homeToken, 3, 1);
    expect(res.status).toBe(409);
    expect(res.body.block).toBe('SPORT');
  });
});

describe('one team reporting while the other stays silent', () => {
  const HOUR = 60 * 60 * 1000;
  const later = (hours: number) => new Date(Date.now() + hours * HOUR);
  const load = (id: string) => prisma.game.findUniqueOrThrow({ where: { id } });
  const claims = (gameId: string, token: string) =>
    request(app).get(`/api/games/${gameId}/result-claims`).set(as(token));

  it('counts the only score after a day, and not before', async () => {
    const gameId = await newGame();
    const sent = await claim(gameId, homeTeamId, homeToken, 4, 1);
    expect(sent.body.outcome).toBe('WAITING');

    // The silent team learns how long it has, still without the score.
    const peek = await claims(gameId, awayToken);
    const left = new Date(peek.body.deadline).getTime() - Date.now();
    expect(left).toBeGreaterThan(23.9 * HOUR);
    expect(left).toBeLessThanOrEqual(24 * HOUR);
    expect(peek.body.claims[0].homeScore).toBeNull();

    await settleOverdueClaims(later(23));
    expect((await load(gameId)).confirmedAt).toBeNull();

    await settleOverdueClaims(later(25));
    const game = await load(gameId);
    expect(game).toMatchObject({ homeScore: 4, awayScore: 1, status: 'COMPLETED', confirmedById: null });
    expect(game.confirmedAt).not.toBeNull();

    const trail = await prisma.auditLog.findMany({ where: { entityType: 'Game', entityId: gameId } });
    expect(trail.map(entry => entry.action)).toEqual(['DEADLINE_CONFIRM']);
    const after = await claims(gameId, awayToken);
    expect(after.body).toMatchObject({ state: 'CONFIRMED_BY_ONE', block: 'CONFIRMED', deadline: null });

    // Too late to answer now.
    expect((await claim(gameId, awayTeamId, awayToken, 0, 9)).status).toBe(409);
  });

  it('starts the day over for a corrected score, but not for the same one sent again', async () => {
    const gameId = await newGame();
    await claim(gameId, homeTeamId, homeToken, 2, 1);
    const old = new Date(Date.now() - 20 * HOUR);
    await prisma.gameResultClaim.updateMany({ where: { gameId }, data: { updatedAt: old } });

    const same = await claim(gameId, homeTeamId, homeToken, 2, 1);
    expect(new Date(same.body.deadline).getTime()).toBe(old.getTime() + 24 * HOUR);

    const corrected = await claim(gameId, homeTeamId, homeToken, 3, 1);
    expect(new Date(corrected.body.deadline).getTime()).toBeGreaterThan(Date.now() + 23 * HOUR);
  });

  it('leaves two different scores to the season manager', async () => {
    const gameId = await newGame();
    await claim(gameId, homeTeamId, homeToken, 3, 1);
    await claim(gameId, awayTeamId, awayToken, 3, 2);
    await settleOverdueClaims(later(48));
    expect((await load(gameId)).confirmedAt).toBeNull();
  });

  it('does not overrule a score already on the game', async () => {
    const gameId = await newGame();
    await request(app).put(`/api/games/${gameId}`).set(as(adminToken))
      .send({ homeScore: 2, awayScore: 2, status: 'COMPLETED' });
    const sent = await claim(gameId, homeTeamId, homeToken, 5, 2);
    expect(sent.body.deadline).toBeNull();
    await settleOverdueClaims(later(48));
    expect(await load(gameId)).toMatchObject({ homeScore: 2, awayScore: 2, confirmedAt: null });
  });

  it('leaves a game the season manager reopened alone until a new score is sent', async () => {
    const gameId = await newGame();
    await claim(gameId, homeTeamId, homeToken, 4, 0);
    await settleOverdueClaims(later(25));
    const reopened = await request(app).post(`/api/games/${gameId}/reopen`).set(as(adminToken))
      .send({ reason: 'Wrong score' });
    expect(reopened.status).toBe(200);
    // The score stays on the game when it is reopened, so clear it as a correction would.
    await prisma.game.update({ where: { id: gameId }, data: { homeScore: null, awayScore: null, status: 'SCHEDULED' } });

    await settleOverdueClaims(later(48));
    expect((await load(gameId)).confirmedAt).toBeNull();

    const again = await claim(gameId, homeTeamId, homeToken, 4, 1);
    expect(again.body.deadline).not.toBeNull();
  });

  it('forgets a score sent before the game was moved to another day', async () => {
    const gameId = await newGame();
    await claim(gameId, homeTeamId, homeToken, 1, 0);
    await prisma.gameResultClaim.updateMany({ where: { gameId }, data: { updatedAt: new Date('2026-04-01T21:00:00Z') } });
    await request(app).put(`/api/games/${gameId}`).set(as(adminToken)).send({ date: '2026-04-08T18:00:00.000Z' });
    await settleOverdueClaims(later(48));
    expect((await load(gameId)).confirmedAt).toBeNull();
  });

  it('waits for the season manager when the season confirms by hand or is not paid for', async () => {
    const gameId = await newGame();
    await claim(gameId, homeTeamId, homeToken, 2, 0);
    for (const data of [{ autoConfirmAgreed: false }, { plan: 'UNPAID' as const }]) {
      await prisma.season.update({ where: { id: seasonId }, data });
      try {
        await settleOverdueClaims(later(48));
        expect((await load(gameId)).confirmedAt).toBeNull();
        expect((await claims(gameId, awayToken)).body.deadline).toBeNull();
      } finally {
        await prisma.season.update({ where: { id: seasonId }, data: { autoConfirmAgreed: true, plan: 'FREE' } });
      }
    }
    await settleOverdueClaims(later(48));
    expect((await load(gameId)).confirmedAt).not.toBeNull();
  });

  it('settles a game only once when the second score arrives as the day ends', async () => {
    const gameId = await newGame();
    await claim(gameId, homeTeamId, homeToken, 3, 0);
    const [, answer] = await Promise.all([
      settleOverdueClaims(later(25)),
      claim(gameId, awayTeamId, awayToken, 0, 3),
    ]);
    const game = await load(gameId);
    if (answer.status === 409) expect(game).toMatchObject({ homeScore: 3, awayScore: 0, status: 'COMPLETED' });
    else expect(game.confirmedAt).toBeNull();
    expect(await prisma.auditLog.count({ where: { entityId: gameId, action: { contains: 'CONFIRM' } } })).toBe(answer.status === 409 ? 1 : 0);
  });
});
