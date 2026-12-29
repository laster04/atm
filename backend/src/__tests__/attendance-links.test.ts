import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../app.js';
import prisma from '../config/database.js';
import { startOfToday } from '../services/teamEvents/attendance.js';

const stamp = Date.now();
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const at = (offset: number): string => new Date(Date.now() + offset).toISOString();

type Account = { id: string; email: string; token: string };
async function account(label: string, role: 'ADMIN' | 'USER' = 'USER'): Promise<Account> {
  const email = `${label}-${stamp}@test.com`;
  const user = await prisma.user.create({
    data: { email, password: await bcrypt.hash('password123', 4), name: label, role, active: true, emailVerified: true },
  });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  return { id: user.id, email, token: login.body.token as string };
}

let admin: Account;
let leagueManager: Account;
let manager: Account;
let playerAccount: Account;
let stranger: Account;
let seasonId: string;
let teamId: string;
let otherTeamId: string;
let linked: string; // pays per match, has an account
let perMatch: string; // pays per match, no account
let longTerm: string;
let unset: string;
let upcoming: string;
let training: string;

const newEvent = async (offset: number, type = 'MATCH', team = teamId): Promise<string> => {
  const startsAt = new Date(at(offset));
  // A match mirrors a real fixture; the archive tests look for ones that do not.
  const game = type === 'MATCH'
    ? await prisma.game.create({ data: { seasonId, homeTeamId: teamId, awayTeamId: otherTeamId, date: startsAt } })
    : null;
  const event = await prisma.teamEvent.create({
    data: { teamId: team, type: type as 'MATCH', title: `${type} ${offset}`, startsAt, gameId: game?.id },
  });
  return event.id;
};
const answer = (eventId: string, playerId: string, status: string, token = manager.token) =>
  request(app).put(`/api/events/${eventId}/attendance/${playerId}`).set(auth(token)).send({ status });
const pay = (eventId: string, playerId: string, paid: unknown, token = manager.token) =>
  request(app).put(`/api/events/${eventId}/payments/${playerId}`).set(auth(token)).send({ paid });
const payType = (playerId: string, paymentType: unknown, token = manager.token) =>
  request(app).put(`/api/events/players/${playerId}/payment-type`).set(auth(token)).send({ paymentType });
const overview = (token = manager.token) =>
  request(app).get(`/api/events/team/${teamId}/overview`).set(auth(token));
const event = (id: string, token = manager.token) => request(app).get(`/api/events/${id}`).set(auth(token));
const links = (token = manager.token) => request(app).post(`/api/events/team/${teamId}/links`).set(auth(token));
const tokenOf = async (playerId: string): Promise<string> => {
  const res = await links();
  const link = res.body.find((row: { playerId: string }) => row.playerId === playerId);
  return link.url.split('/dochazka/')[1];
};
const rowOf = (res: { body: { players: { id: string }[] } }, playerId: string) =>
  res.body.players.find(player => player.id === playerId) as unknown as Record<string, unknown> & {
    matches: Record<string, string>;
  };

beforeAll(async () => {
  [admin, leagueManager, manager, playerAccount, stranger] = await Promise.all([
    account('admin-att', 'ADMIN'),
    account('league-att'),
    account('manager-att'),
    account('player-att'),
    account('stranger-att'),
  ]);
  const league = await prisma.league.create({
    data: { name: `Attendance League ${stamp}`, sportType: 'HOCKEY', managerId: leagueManager.id },
  });
  const season = await prisma.season.create({
    data: {
      name: `Attendance Season ${stamp}`,
      leagueId: league.id,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-12-31'),
      status: 'ACTIVE',
    },
  });
  const team = await prisma.team.create({
    data: { name: `Attendance Team ${stamp}`, managerId: manager.id, seasonTeams: { create: { seasonId: season.id } } },
  });
  const other = await prisma.team.create({
    data: { name: `Other Team ${stamp}`, seasonTeams: { create: { seasonId: season.id } } },
  });
  seasonId = season.id;
  teamId = team.id;
  otherTeamId = other.id;
  const player = async (name: string, number: number, userId?: string) =>
    (await prisma.player.create({ data: { name, number, teamId, userId } })).id;
  linked = await player('Linked', 4, playerAccount.id);
  perMatch = await player('Per Match', 7);
  longTerm = await player('Long Term', 9);
  unset = await player('Unset', 10);
  upcoming = await newEvent(3 * DAY);
  training = await newEvent(2 * DAY, 'TRAINING');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('how a player pays', () => {
  it('is set by the team manager', async () => {
    for (const id of [linked, perMatch]) {
      const res = await payType(id, 'PER_MATCH');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ playerId: id, paymentType: 'PER_MATCH' });
    }
    expect((await payType(longTerm, 'LONG_TERM')).status).toBe(200);
  });

  it('refuses an unknown type', async () => {
    expect((await payType(perMatch, 'WEEKLY')).status).toBe(400);
    expect((await payType(perMatch, undefined)).status).toBe(400);
  });

  it('is closed to the league manager, the player and strangers', async () => {
    for (const who of [leagueManager, playerAccount, stranger]) {
      expect((await payType(linked, 'LONG_TERM', who.token)).status).toBe(403);
    }
    expect((await payType(perMatch, 'PER_MATCH', admin.token)).status).toBe(200);
  });
});

describe('paying for a match', () => {
  beforeAll(async () => {
    await answer(upcoming, perMatch, 'ATTENDING');
    await answer(upcoming, longTerm, 'ATTENDING');
    await answer(upcoming, linked, 'MAYBE');
  });

  it('shows the manager who pays and who has paid', async () => {
    const res = await event(upcoming);
    expect(res.status).toBe(200);
    expect(res.body.payments).toBe(true);
    expect(rowOf(res, perMatch)).toMatchObject({ status: 'ATTENDING', paymentType: 'PER_MATCH', perMatch: true, paid: false });
    expect(rowOf(res, longTerm)).toMatchObject({ status: 'ATTENDING', paymentType: 'LONG_TERM', perMatch: false });
    expect(rowOf(res, unset)).toMatchObject({ status: 'NO_RESPONSE', paymentType: null, perMatch: false });
  });

  it('is marked and taken back', async () => {
    expect((await pay(upcoming, perMatch, true)).body).toEqual({ playerId: perMatch, paid: true });
    expect(rowOf(await event(upcoming), perMatch).paid).toBe(true);
    expect((await pay(upcoming, perMatch, false)).status).toBe(200);
    expect(rowOf(await event(upcoming), perMatch).paid).toBe(false);
  });

  it('is refused for someone who pays long-term, is not coming, or has not answered', async () => {
    for (const id of [longTerm, linked, unset]) expect((await pay(upcoming, id, true)).status).toBe(409);
    expect((await pay(upcoming, perMatch, 'yes')).status).toBe(400);
  });

  it('is refused for a training', async () => {
    await answer(training, perMatch, 'ATTENDING');
    expect((await pay(training, perMatch, true)).status).toBe(409);
    expect((await event(training)).body.payments).toBe(false);
  });

  it('is closed to the league manager and the player', async () => {
    for (const who of [leagueManager, playerAccount, stranger]) {
      expect((await pay(upcoming, perMatch, true, who.token)).status).toBe(403);
    }
  });

  it('survives a change of the answer', async () => {
    await pay(upcoming, perMatch, true);
    await answer(upcoming, perMatch, 'NOT_ATTENDING');
    expect(rowOf(await event(upcoming), perMatch)).toMatchObject({ status: 'NOT_ATTENDING', paid: true });
    await answer(upcoming, perMatch, 'ATTENDING');
    await pay(upcoming, perMatch, false);
  });
});

describe('payments stay with the team manager', () => {
  const leaks = (body: unknown) => /perMatch|paidAt|"paid"|paymentType|linkToken|dochazka/.test(JSON.stringify(body));

  it('are left out of everything the league manager can open', async () => {
    const one = await event(upcoming, leagueManager.token);
    expect(one.status).toBe(200);
    expect(one.body.payments).toBe(false);
    const all = await overview(leagueManager.token);
    expect(all.status).toBe(200);
    expect(all.body.payments).toBe(false);
    const calendar = await request(app).get(`/api/events/team/${teamId}`).set(auth(leagueManager.token));
    for (const res of [one, all, calendar]) expect(leaks(res.body)).toBe(false);
  });

  it('are left out of what the player sees and of saved answers', async () => {
    const calendar = await request(app).get(`/api/events/team/${teamId}`).set(auth(playerAccount.token));
    const mine = await request(app).get('/api/events/mine').set(auth(playerAccount.token));
    const saved = await answer(upcoming, linked, 'MAYBE', playerAccount.token);
    const page = await request(app).get(`/api/attendance/${await tokenOf(linked)}`);
    for (const res of [calendar, mine, saved, page]) {
      expect(res.status).toBe(200);
      expect(leaks(res.body)).toBe(false);
    }
  });

  it('are left out of the public roster, team and player pages', async () => {
    await links();
    for (const url of [`/api/teams/${teamId}`, `/api/players/team/${teamId}`, `/api/players/${perMatch}`]) {
      for (const headers of [{}, auth(manager.token)]) {
        const res = await request(app).get(url).set(headers);
        expect(res.status).toBe(200);
        expect(leaks(res.body)).toBe(false);
      }
    }
  });

  it('keeps the player and strangers out of the manager screens', async () => {
    for (const who of [playerAccount, stranger]) {
      expect((await event(upcoming, who.token)).status).toBe(403);
      expect((await overview(who.token)).status).toBe(403);
      expect((await links(who.token)).status).toBe(403);
    }
    expect((await request(app).get(`/api/events/${upcoming}`)).status).toBe(401);
  });
});

describe('the event of a league game', () => {
  const byGame = (gameId: string, token = manager.token, team = teamId) =>
    request(app).get(`/api/events/team/${team}/game/${gameId}`).set(auth(token));
  const gameOf = async (eventId: string) =>
    (await prisma.teamEvent.findUniqueOrThrow({ where: { id: eventId } })).gameId!;

  it('is found by the game, the same as by its own id', async () => {
    const res = await byGame(await gameOf(upcoming));
    expect(res.status).toBe(200);
    expect(res.body).toEqual((await event(upcoming)).body);
    expect(res.body.payments).toBe(true);
  });

  it('keeps payments from the league manager and is closed to players and strangers', async () => {
    const gameId = await gameOf(upcoming);
    const league = await byGame(gameId, leagueManager.token);
    expect(league.status).toBe(200);
    expect(league.body.payments).toBe(false);
    expect(JSON.stringify(league.body)).not.toMatch(/paymentType|"paid"|perMatch/);
    expect((await byGame(gameId, playerAccount.token)).status).toBe(403);
    expect((await byGame(gameId, stranger.token)).status).toBe(403);
    expect((await request(app).get(`/api/events/team/${teamId}/game/${gameId}`)).status).toBe(401);
  });

  it('is only ever the event of the team asked for', async () => {
    const gameId = await gameOf(upcoming);
    expect((await byGame(gameId, admin.token, otherTeamId)).status).toBe(404);
    expect((await byGame('00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });

  it('is named by the overview, so that a match there can be opened', async () => {
    const played = await newEvent(-2 * DAY);
    const match = (await overview()).body.matches.find((row: { id: string }) => row.id === played);
    expect(match.gameId).toBe(await gameOf(played));
    await prisma.game.delete({ where: { id: match.gameId } });
    await prisma.teamEvent.deleteMany({ where: { id: played } });
  });
});

describe('the overview', () => {
  let lastWeek: string;
  let twoWeeksAgo: string;

  beforeAll(async () => {
    twoWeeksAgo = await newEvent(-14 * DAY);
    lastWeek = await newEvent(-7 * DAY);
    await newEvent(-3 * DAY, 'TRAINING');
    await newEvent(-400 * DAY);
    for (const id of [twoWeeksAgo, lastWeek]) {
      await answer(id, perMatch, 'ATTENDING');
      await answer(id, longTerm, 'ATTENDING');
    }
    await answer(lastWeek, linked, 'NOT_ATTENDING');
    await pay(twoWeeksAgo, perMatch, true);
  });

  it('lists played matches in order, without trainings, coming matches or old ones', async () => {
    const res = await overview();
    expect(res.status).toBe(200);
    expect(res.body.matches.map((match: { id: string }) => match.id)).toEqual([twoWeeksAgo, lastWeek]);
  });

  it('tells who came, who paid and who owes', async () => {
    const res = await overview();
    expect(rowOf(res, perMatch).matches).toEqual({ [twoWeeksAgo]: 'PAID', [lastWeek]: 'OWES' });
    expect(rowOf(res, longTerm).matches).toEqual({ [twoWeeksAgo]: 'CAME', [lastWeek]: 'CAME' });
    expect(rowOf(res, linked).matches).toEqual({});
  });

  it('shows the league manager only who came', async () => {
    const res = await overview(leagueManager.token);
    expect(rowOf(res, perMatch).matches).toEqual({ [twoWeeksAgo]: 'CAME', [lastWeek]: 'CAME' });
  });

  it('drops the debt when the manager corrects the answer', async () => {
    await answer(lastWeek, perMatch, 'NOT_ATTENDING');
    expect(rowOf(await overview(), perMatch).matches).toEqual({ [twoWeeksAgo]: 'PAID' });
    await answer(lastWeek, perMatch, 'ATTENDING');
    expect(rowOf(await overview(), perMatch).matches[lastWeek]).toBe('OWES');
  });

  it('keeps old debts and invents none when the way of paying changes', async () => {
    await payType(perMatch, 'LONG_TERM');
    await payType(longTerm, 'PER_MATCH');
    const res = await overview();
    expect(rowOf(res, perMatch).matches).toEqual({ [twoWeeksAgo]: 'PAID', [lastWeek]: 'OWES' });
    expect(rowOf(res, longTerm).matches).toEqual({ [twoWeeksAgo]: 'CAME', [lastWeek]: 'CAME' });

    // The coming match follows the new setting for both.
    const coming = await event(upcoming);
    expect(rowOf(coming, perMatch).perMatch).toBe(false);
    expect(rowOf(coming, longTerm).perMatch).toBe(true);

    await payType(perMatch, 'PER_MATCH');
    await payType(longTerm, 'LONG_TERM');
  });

  it('keeps a paid match paid when the player goes long-term', async () => {
    await pay(upcoming, perMatch, true);
    await payType(perMatch, 'LONG_TERM');
    expect(rowOf(await event(upcoming), perMatch)).toMatchObject({ perMatch: true, paid: true });
    await payType(perMatch, 'PER_MATCH');
  });
});

describe('a personal link', () => {
  it('is made once for every player and stays the same', async () => {
    const [first, second] = await Promise.all([links(), links()]);
    expect(first.status).toBe(200);
    expect(first.body).toHaveLength(4);
    const urls = (res: typeof first) =>
      Object.fromEntries(res.body.map((row: { playerId: string; url: string }) => [row.playerId, row.url]));
    expect(urls(first)).toEqual(urls(second));
    expect(new Set(Object.values(urls(first))).size).toBe(4);
  });

  it('gives two managers opening the list at once the same new link', async () => {
    const fresh = await prisma.player.create({ data: { name: 'Fresh', number: 60, teamId } });
    const results = await Promise.all([links(), links(leagueManager.token), links(admin.token)]);
    const urls = results.map(res => res.body.find((row: { playerId: string }) => row.playerId === fresh.id).url);
    expect(new Set(urls).size).toBe(1);
    await prisma.player.delete({ where: { id: fresh.id } });
  });

  it('opens the upcoming events with the player\'s own answers and no account', async () => {
    const res = await request(app).get(`/api/attendance/${await tokenOf(perMatch)}`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.player).toEqual({ name: 'Per Match', number: 7 });
    expect(res.body.team.id).toBe(teamId);
    expect(res.body.events.map((row: { id: string }) => row.id)).toEqual([training, upcoming]);
    expect(res.body.events[1].status).toBe('ATTENDING');
    expect(JSON.stringify(res.body)).not.toContain('Long Term');
  });

  it('answers for that player, with nobody recorded as the account behind it', async () => {
    const token = await tokenOf(unset);
    const res = await request(app).put(`/api/attendance/${token}/events/${upcoming}`).send({ status: 'NOT_ATTENDING' });
    expect(res.status).toBe(200);
    expect(res.body.events.find((row: { id: string }) => row.id === upcoming).status).toBe('NOT_ATTENDING');
    const row = await prisma.attendance.findUniqueOrThrow({
      where: { eventId_playerId: { eventId: upcoming, playerId: unset } },
    });
    expect(row).toMatchObject({ status: 'NOT_ATTENDING', respondedById: null, perMatch: false });
    expect(row.respondedAt).not.toBeNull();
  });

  it('leaves the manager\'s note alone', async () => {
    await request(app).put(`/api/events/${training}/attendance/${unset}`).set(auth(manager.token))
      .send({ status: 'MAYBE', note: 'Injured' });
    await request(app).put(`/api/attendance/${await tokenOf(unset)}/events/${training}`).send({ status: 'ATTENDING' });
    const row = await prisma.attendance.findUniqueOrThrow({
      where: { eventId_playerId: { eventId: training, playerId: unset } },
    });
    expect(row).toMatchObject({ status: 'ATTENDING', note: 'Injured' });
  });

  it('refuses other statuses, started events and other teams\' events', async () => {
    const token = await tokenOf(perMatch);
    const put = (eventId: string, status: unknown) =>
      request(app).put(`/api/attendance/${token}/events/${eventId}`).send({ status });
    expect((await put(upcoming, 'NO_RESPONSE')).status).toBe(400);
    expect((await put(upcoming, undefined)).status).toBe(400);
    expect((await put(await newEvent(-HOUR, 'OTHER'), 'ATTENDING')).status).toBe(409);
    expect((await put(await newEvent(DAY, 'MATCH', otherTeamId), 'ATTENDING')).status).toBe(404);
    expect((await put('nonsense', 'ATTENDING')).status).toBe(404);
  });

  it('stops working once it is replaced', async () => {
    const before = await tokenOf(perMatch);
    expect((await request(app).post(`/api/events/players/${perMatch}/link`).set(auth(stranger.token))).status).toBe(403);
    const res = await request(app).post(`/api/events/players/${perMatch}/link`).set(auth(manager.token));
    expect(res.status).toBe(200);
    expect((await request(app).get(`/api/attendance/${before}`)).status).toBe(404);
    expect((await request(app).put(`/api/attendance/${before}/events/${upcoming}`).send({ status: 'MAYBE' })).status).toBe(404);
    const after = res.body.url.split('/dochazka/')[1];
    expect(after).toBe(await tokenOf(perMatch));
    expect((await request(app).get(`/api/attendance/${after}`)).status).toBe(200);
    // Replacing a link does not touch how the player pays.
    expect(rowOf(await event(upcoming), perMatch).paymentType).toBe('PER_MATCH');
  });

  it('tells an admin when the player does not exist', async () => {
    const res = await request(app).post('/api/events/players/nobody/link').set(auth(admin.token));
    expect(res.status).toBe(404);
  });

  it('dies with the way of paying when the player moves to another team', async () => {
    const mover = await prisma.player.create({ data: { name: 'Mover', number: 61, teamId } });
    await payType(mover.id, 'PER_MATCH');
    const token = await tokenOf(mover.id);
    const moved = await request(app).patch(`/api/players/${mover.id}/move`).set(auth(admin.token))
      .send({ targetTeamId: otherTeamId });
    expect(moved.status).toBe(200);
    expect((await request(app).get(`/api/attendance/${token}`)).status).toBe(404);
    expect(await prisma.playerPrivate.findUnique({ where: { playerId: mover.id } })).toBeNull();
  });
});

describe('a player with an account', () => {
  it('can give the very first answer from their own list', async () => {
    const fresh = await newEvent(5 * DAY);
    const mine = await request(app).get('/api/events/mine').set(auth(playerAccount.token));
    const row = mine.body.find((e: { id: string }) => e.id === fresh);
    expect(row.myAttendance).toEqual({ id: null, playerId: linked, status: 'NO_RESPONSE', note: null });
    const saved = await answer(fresh, row.myAttendance.playerId, 'ATTENDING', playerAccount.token);
    expect(saved.status).toBe(200);
  });

  it('cannot change the answer once the event has started, but the manager can', async () => {
    const started = await newEvent(-HOUR, 'OTHER');
    expect((await answer(started, linked, 'NOT_ATTENDING', playerAccount.token)).status).toBe(409);
    expect((await answer(started, linked, 'NOT_ATTENDING')).status).toBe(200);
  });
});

describe('the start of the day', () => {
  it('is midnight in Prague, in winter and in summer', () => {
    expect(startOfToday(new Date('2026-12-28T23:30:00Z')).toISOString()).toBe('2026-12-28T23:00:00.000Z');
    expect(startOfToday(new Date('2026-07-01T21:59:00Z')).toISOString()).toBe('2026-06-30T22:00:00.000Z');
  });
});
