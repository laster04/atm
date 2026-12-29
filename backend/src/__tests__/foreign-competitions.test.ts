import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../app.js';
import prisma from '../config/database.js';

/**
 * Anyone may start a league or a tournament. Running one must not reach into
 * anyone else's: not their teams, not their groups, not their results.
 */

const stamp = Date.now();
const TAG = `Foreign${stamp}`;

let ownerId: string;
let ownerEmail: string;
let intruderId: string;
let intruder: { Authorization: string };
let owner: { Authorization: string };

// The owner's private, finished league.
let seasonId: string;
let teamId: string;
let playerId: string;
let groupId: string;

// What the intruder made for themselves.
let ownLeagueId: string;
let ownSeasonId: string;

async function account(label: string) {
  const email = `${label}-foreign-${stamp}@test.com`;
  const user = await prisma.user.create({
    data: { email, password: await bcrypt.hash('password123', 4), name: label, emailVerified: true },
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  return { id: user.id, email, headers: { Authorization: `Bearer ${res.body.token}` } };
}

const cup = async (managerId: string) => {
  const series = await prisma.tournamentSeries.create({ data: { name: `${TAG} cup`, sportType: 'HOCKEY', managerId } });
  const tournament = await prisma.tournament.create({ data: { name: `${TAG} cup`, seriesId: series.id } });
  const group = await prisma.tournamentGroup.create({ data: { name: 'A', tournamentId: tournament.id } });
  const [home, away] = await Promise.all(['home', 'away'].map((name) => prisma.tournamentTeam.create({
    data: { name, tournamentId: tournament.id, players: { create: { name: `${name} player`, bornYear: 2011 } } },
    include: { players: true },
  })));
  const game = await prisma.tournamentGame.create({
    data: { tournamentId: tournament.id, groupId: group.id, phase: 'GROUP', homeTeamId: home.id, awayTeamId: away.id },
  });
  const statistic = await prisma.tournamentGameStatistic.create({
    data: { gameId: game.id, playerId: home.players[0].id, goals: 1 },
  });
  return { series, tournament, group, home, away, game, statistic };
};

beforeAll(async () => {
  const [first, second] = await Promise.all([account('owner'), account('intruder')]);
  ({ id: ownerId, email: ownerEmail, headers: owner } = first);
  ({ id: intruderId, headers: intruder } = second);

  const league = await prisma.league.create({
    data: { name: `${TAG} league`, sportType: 'HOCKEY', managerId: ownerId, visibility: 'PRIVATE' },
  });
  const season = await prisma.season.create({
    data: {
      name: `${TAG} season`, leagueId: league.id, status: 'COMPLETED', visibility: 'PRIVATE',
      startDate: new Date('2026-01-01'), endDate: new Date('2026-06-30'),
    },
  });
  seasonId = season.id;
  groupId = (await prisma.seasonGroup.create({ data: { seasonId, name: 'East' } })).id;
  const team = await prisma.team.create({
    data: {
      name: `${TAG} team`, managerId: ownerId, seasonTeams: { create: { seasonId } },
      players: { create: { name: 'Player', bornYear: 2011, note: 'private' } },
    },
    include: { players: true },
  });
  teamId = team.id;
  playerId = team.players[0].id;

  ownLeagueId = (await request(app).post('/api/leagues').set(intruder)
    .send({ name: `${TAG} own league`, sportType: 'HOCKEY' })).body.id;
  ownSeasonId = (await request(app).post('/api/seasons').set(intruder)
    .send({ name: `${TAG} own season`, leagueId: ownLeagueId, startDate: '2027-01-01', endDate: '2027-06-30' })).body.id;
  expect(ownSeasonId).toBeTruthy();
});

afterAll(async () => {
  await prisma.game.deleteMany({ where: { season: { name: { startsWith: TAG } } } });
  await prisma.league.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.team.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.tournamentSeries.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: `-foreign-${stamp}@test.com` } } });
  await prisma.$disconnect();
});

describe("someone else's team", () => {
  it('cannot be added to a season of one\'s own', async () => {
    const added = await request(app).post(`/api/teams/${teamId}/seasons/${ownSeasonId}`).set(intruder);
    expect(added.status).toBe(403);
    expect(added.body.code).toBe('TEAM_NOT_YOURS');
    const copied = await request(app).post(`/api/seasons/${ownSeasonId}/copy-teams`).set(intruder).send({ teamIds: [teamId] });
    expect(copied.status).toBe(403);
    expect(await prisma.seasonTeam.count({ where: { teamId, seasonId: ownSeasonId } })).toBe(0);
  });

  it('is refused even next to a team that is one\'s own', async () => {
    const own = await prisma.team.create({ data: { name: `${TAG} own team`, managerId: intruderId } });
    const res = await request(app).post(`/api/seasons/${ownSeasonId}/copy-teams`).set(intruder).send({ teamIds: [own.id, teamId] });
    expect(res.status).toBe(403);
    expect(await prisma.seasonTeam.count({ where: { seasonId: ownSeasonId } })).toBe(0);
  });

  it('is not offered, and neither is its manager\'s address', async () => {
    const res = await request(app).get(`/api/teams/available/${ownSeasonId}`).set(intruder);
    expect(res.status).toBe(200);
    expect(res.body.map((team: { name: string }) => team.name)).toEqual([`${TAG} own team`]);
    expect(res.text).not.toContain('@test.com');
    expect((await request(app).get(`/api/seasons/${seasonId}/copyable-teams`).set(intruder)).status).toBe(403);
  });

  it('stays closed: roster, name, manager and players', async () => {
    expect((await request(app).put(`/api/teams/${teamId}`).set(intruder).send({ managerId: intruderId })).status).toBe(403);
    expect((await request(app).delete(`/api/players/${playerId}`).set(intruder)).status).toBe(403);
    expect((await request(app).get(`/api/teams/${teamId}`).set(intruder)).body.players[0]).not.toHaveProperty('note');
  });

  it('cannot be given a game in a season it does not play in', async () => {
    const sides = await Promise.all(['one', 'two'].map(async (name) =>
      (await request(app).post(`/api/teams/season/${ownSeasonId}`).set(intruder).send({ name: `${TAG} ${name}` })).body.id));
    const game = await request(app).post(`/api/games/season/${ownSeasonId}`).set(intruder)
      .send({ homeTeamId: sides[0], awayTeamId: sides[1], date: '2027-02-01T18:00:00Z' });
    expect(game.status).toBe(201);
    const res = await request(app).put(`/api/games/${game.body.id}`).set(intruder).send({ awayTeamId: teamId });
    expect(res.status).toBe(400);
    // Swapping the two sides is still fine.
    const swapped = await request(app).put(`/api/games/${game.body.id}`).set(intruder)
      .send({ homeTeamId: sides[1], awayTeamId: sides[0] });
    expect(swapped.status).toBe(200);
  });
});

describe('a team of one\'s own', () => {
  it('can be added by its manager, and copied on by the league it played in', async () => {
    const own = await prisma.team.findFirstOrThrow({ where: { name: `${TAG} own team` } });
    expect((await request(app).post(`/api/teams/${own.id}/seasons/${ownSeasonId}`).set(intruder)).status).toBe(201);

    // The owner's team changes manager; the league it played in may still copy it.
    await prisma.team.update({ where: { id: teamId }, data: { managerId: null } });
    const league = await prisma.season.findUniqueOrThrow({ where: { id: seasonId }, select: { leagueId: true } });
    const next = await request(app).post('/api/seasons').set(owner)
      .send({ name: `${TAG} next`, leagueId: league.leagueId, startDate: '2027-01-01', endDate: '2027-06-30' });
    const offered = await request(app).get(`/api/seasons/${seasonId}/copyable-teams`).set(owner);
    expect(offered.body.map((team: { id: string }) => team.id)).toEqual([teamId]);
    const copied = await request(app).post(`/api/seasons/${next.body.id}/copy-teams`).set(owner).send({ teamIds: [teamId] });
    expect(copied.status).toBe(201);
    await prisma.team.update({ where: { id: teamId }, data: { managerId: ownerId } });
  });
});

describe('naming a manager', () => {
  it('is not a way to read a stranger\'s address', async () => {
    const team = await request(app).post(`/api/teams/season/${ownSeasonId}`).set(intruder)
      .send({ name: `${TAG} bait`, managerId: ownerId });
    expect(team.status).toBe(403);
    expect(team.text).not.toContain(ownerEmail);

    const mine = await request(app).post(`/api/teams/season/${ownSeasonId}`).set(intruder)
      .send({ name: `${TAG} mine`, managerId: intruderId });
    expect(mine.status).toBe(201);
    expect((await request(app).put(`/api/teams/${mine.body.id}`).set(intruder).send({ managerId: ownerId })).status).toBe(403);
    expect((await request(app).put(`/api/teams/${mine.body.id}`).set(intruder).send({ managerId: null })).status).toBe(200);
  });

  it('does not hand a tournament series to someone who did not ask for it', async () => {
    const series = await request(app).post('/api/tournaments/series').set(intruder)
      .send({ name: `${TAG} series`, sportType: 'HOCKEY' });
    const res = await request(app).put(`/api/tournaments/series/${series.body.id}`).set(intruder).send({ managerId: ownerId });
    expect(res.status).toBe(403);
    expect((await request(app).put(`/api/tournaments/series/${series.body.id}`).set(intruder)
      .send({ name: `${TAG} renamed`, managerId: intruderId })).status).toBe(200);
  });
});

describe("another season's divisions", () => {
  it('cannot be renamed or deleted through one\'s own season', async () => {
    const path = `/api/seasons/${ownSeasonId}/groups/${groupId}`;
    expect((await request(app).put(path).set(intruder).send({ name: 'Taken' })).status).toBe(404);
    expect((await request(app).delete(path).set(intruder)).status).toBe(404);
    expect((await prisma.seasonGroup.findUniqueOrThrow({ where: { id: groupId } })).name).toBe('East');
  });

  it('still answer to their own season', async () => {
    const res = await request(app).put(`/api/seasons/${seasonId}/groups/${groupId}`).set(owner).send({ name: 'West' });
    expect(res.status).toBe(200);
  });
});

describe("another tournament's games", () => {
  it('keep their statistics', async () => {
    const [theirs, own] = [await cup(ownerId), await cup(intruderId)];
    const path = `/api/tournaments/games/${own.game.id}/statistics/${theirs.statistic.id}`;
    expect((await request(app).put(path).set(intruder).send({ goals: 99 })).status).toBe(404);
    expect((await request(app).delete(path).set(intruder)).status).toBe(404);
    expect((await prisma.tournamentGameStatistic.findUniqueOrThrow({ where: { id: theirs.statistic.id } })).goals).toBe(1);

    const mine = `/api/tournaments/games/${own.game.id}/statistics/${own.statistic.id}`;
    expect((await request(app).put(mine).set(intruder).send({ goals: 2 })).status).toBe(200);
    expect((await request(app).delete(mine).set(intruder)).status).toBe(200);
  });

  it('cannot be mixed with teams, groups or players from elsewhere', async () => {
    const [theirs, own] = [await cup(ownerId), await cup(intruderId)];
    const create = (body: object) =>
      request(app).post(`/api/tournaments/${own.tournament.id}/games`).set(intruder).send({ phase: 'GROUP', ...body });
    expect((await create({ groupId: theirs.group.id })).status).toBe(400);
    expect((await create({ homeTeamId: theirs.home.id })).status).toBe(400);
    expect((await create({ groupId: own.group.id, homeTeamId: own.home.id, awayTeamId: own.away.id })).status).toBe(201);

    const game = `/api/tournaments/games/${own.game.id}`;
    expect((await request(app).put(game).set(intruder).send({ homeTeamId: theirs.home.id })).status).toBe(400);
    const scored = await request(app).post(`${game}/statistics`).set(intruder).send({ playerId: theirs.home.players[0].id, goals: 1 });
    expect(scored.status).toBe(400);
    expect(scored.text).not.toContain('2011');
    expect((await request(app).post(`${game}/statistics`).set(intruder)
      .send({ playerId: own.away.players[0].id, goals: 1 })).status).toBe(201);
  });
});
