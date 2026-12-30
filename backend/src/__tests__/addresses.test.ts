import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../app.js';
import prisma from '../config/database.js';
import { syncAddresses } from '../services/addresses/sync.js';
import { gamePath, slugify } from '../services/addresses/paths.js';

/**
 * Readable public addresses: who gets one, who keeps it, and what each address
 * opens for whom. Names carry a stamp, as every test file shares one database.
 */
const stamp = `q${Date.now().toString(36)}`;
const NO_ONE = '00000000-0000-4000-8000-000000000000';

let managerId: string;
let managerToken: string;
let adminToken: string;

const resolve = (path: string, token?: string) => {
  const call = request(app).get('/api/addresses/resolve').query({ path });
  return token ? call.set('Authorization', `Bearer ${token}`) : call;
};
/** Where an address leads: the id and the address it should be shown under, or null. */
const where = async (path: string, token?: string) => {
  const res = await resolve(path, token);
  if (res.status === 404) {
    expect(res.body.code).toBe('ADDRESS_NOT_FOUND');
    return null;
  }
  expect(res.status).toBe(200);
  return { id: res.body.id as string, path: res.body.path as string };
};

async function account(label: string, role: 'ADMIN' | 'USER' = 'USER') {
  const email = `${label}-${stamp}@test.com`;
  const user = await prisma.user.create({
    data: { email, password: await bcrypt.hash('password123', 10), name: label, role, active: true, emailVerified: true },
  });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  return { id: user.id, token: res.body.token as string };
}

const league = (name: string, data = {}) => prisma.league.create({ data: { name, sportType: 'HOCKEY', managerId, ...data } });
const season = (leagueId: string, name: string, data = {}) => prisma.season.create({
  data: { name, leagueId, startDate: new Date('2026-09-01'), endDate: new Date('2027-04-01'), status: 'ACTIVE', visibility: 'PUBLIC', ...data },
});
const team = (name: string, seasonId?: string) =>
  prisma.team.create({ data: { name, ...(seasonId && { seasonTeams: { create: { seasonId } } }) } });
const pathOf = {
  league: async (id: string) => (await prisma.league.findUniqueOrThrow({ where: { id } })).path,
  season: async (id: string) => (await prisma.season.findUniqueOrThrow({ where: { id } })).path,
  team: async (id: string) => (await prisma.team.findUniqueOrThrow({ where: { id } })).path,
  tournament: async (id: string) => (await prisma.tournament.findUniqueOrThrow({ where: { id } })).path,
};

beforeAll(async () => {
  ({ id: managerId, token: managerToken } = await account('manager-addresses'));
  ({ token: adminToken } = await account('admin-addresses', 'ADMIN'));
});

afterAll(async () => {
  await prisma.league.deleteMany({ where: { name: { contains: stamp } } });
  await prisma.tournamentSeries.deleteMany({ where: { name: { contains: stamp } } });
  await prisma.team.deleteMany({ where: { name: { contains: stamp } } });
  await prisma.user.deleteMany({ where: { email: { contains: stamp } } });
  await syncAddresses();
  await prisma.$disconnect();
});

describe('A name as an address', () => {
  it.each([
    ['Vylítým Jindřichův Hradec', 'vylitym-jindrichuv-hradec'],
    ['2026 / 2027', '2026-2027'],
    ['  SK-V 41 Tábor z.s. ', 'sk-v-41-tabor-z-s'],
    ['Łódź & Größe Ærø', 'lodz-grosse-aero'],
    ["Žižkov's Příšerně Žluťoučký Kůň", 'zizkovs-priserne-zlutoucky-kun'],
    ['../../admin?x=<b>', 'admin-x-b'],
    ['Динамо', ''],
    ['🏒', ''],
  ])('%s -> %s', (name, slug) => expect(slugify(name)).toBe(slug));

  it('cuts a long name at a word', () => {
    expect(slugify('velmi dlouhy nazev amaterskeho hokejoveho tymu z jindrichova hradce')).toBe('velmi-dlouhy-nazev-amaterskeho-hokejoveho-tymu-z-jindrichova');
    expect(slugify('x'.repeat(200))).toHaveLength(60);
  });
});

describe('Who gets which address', () => {
  it('gives listed records an address and leaves the rest with their id', async () => {
    const open = await league(`Liga ${stamp}`);
    const hidden = await league(`Skrytá ${stamp}`, { visibility: 'UNLISTED' });
    const closed = await league(`Tajná ${stamp}`, { visibility: 'PRIVATE' });
    const shown = await season(open.id, '2026 / 2027');
    const waiting = await season(open.id, 'Příští rok', { visibility: 'UNLISTED' });
    const unpaid = await season(open.id, 'Nezaplacená', { plan: 'UNPAID' });
    const underHidden = await season(hidden.id, '2026 / 2027');
    const seen = await team(`Hráči ${stamp}`, shown.id);
    const unseen = await team(`Skrytí ${stamp}`, waiting.id);
    await syncAddresses();

    expect(await pathOf.league(open.id)).toBe(`/leagues/liga-${stamp}`);
    expect(await pathOf.season(shown.id)).toBe(`/leagues/liga-${stamp}/2026-2027`);
    expect(await pathOf.team(seen.id)).toBe(`/teams/hraci-${stamp}`);
    for (const path of [pathOf.league(hidden.id), pathOf.league(closed.id), pathOf.season(waiting.id), pathOf.season(unpaid.id), pathOf.season(underHidden.id), pathOf.team(unseen.id)]) {
      expect(await path).toBeNull();
    }
  });

  it('leaves updatedAt alone, and a second pass changes nothing', async () => {
    const { id, updatedAt } = await league(`Klid ${stamp}`);
    await syncAddresses();
    const first = await prisma.league.findUniqueOrThrow({ where: { id } });
    expect(first.updatedAt).toEqual(updatedAt);
    const addresses = await prisma.address.findMany({ orderBy: { id: 'asc' } });
    await syncAddresses();
    expect(await prisma.address.findMany({ orderBy: { id: 'asc' } })).toEqual(addresses);
    expect(await prisma.league.findUniqueOrThrow({ where: { id } })).toEqual(first);
  });

  it('numbers a second record of the same name; a team that plays comes first', async () => {
    const parent = await league(`Dvojice ${stamp}`, { createdAt: new Date('2026-01-01') });
    const other = await league(`Dvojice ${stamp}`, { createdAt: new Date('2026-01-02') });
    const played = await season(parent.id, 'Ročník');
    const sameNameElsewhere = await season(other.id, 'Ročník');
    const empty = await team(`Dvojčata ${stamp}`);
    const playing = await team(`Dvojčata ${stamp}`, played.id);
    await syncAddresses();

    expect(await pathOf.league(parent.id)).toBe(`/leagues/dvojice-${stamp}`);
    expect(await pathOf.league(other.id)).toBe(`/leagues/dvojice-${stamp}-2`);
    // A season only has to differ from the others of its league.
    expect(await pathOf.season(played.id)).toBe(`/leagues/dvojice-${stamp}/rocnik`);
    expect(await pathOf.season(sameNameElsewhere.id)).toBe(`/leagues/dvojice-${stamp}-2/rocnik`);
    expect(await pathOf.team(playing.id)).toBe(`/teams/dvojcata-${stamp}`);
    expect(await pathOf.team(empty.id)).toBe(`/teams/dvojcata-${stamp}-2`);
  });

  it('gives a name without Latin letters a plain word', async () => {
    const parent = await league(`Jmena ${stamp}`);
    const first = await season(parent.id, '🏒', { createdAt: new Date('2026-01-01') });
    const second = await season(parent.id, 'Динамо', { createdAt: new Date('2026-01-02') });
    await syncAddresses();
    expect(await pathOf.season(first.id)).toBe(`/leagues/jmena-${stamp}/season`);
    expect(await pathOf.season(second.id)).toBe(`/leagues/jmena-${stamp}/season-2`);
  });

  it('two passes at once do not trip over each other', async () => {
    const rows = await Promise.all(['a', 'b', 'c'].map(() => league(`Souběh ${stamp}`)));
    await Promise.all([syncAddresses(), syncAddresses(), syncAddresses()]);
    const paths = await Promise.all(rows.map((row) => pathOf.league(row.id)));
    expect(paths.sort()).toEqual([`/leagues/soubeh-${stamp}`, `/leagues/soubeh-${stamp}-2`, `/leagues/soubeh-${stamp}-3`]);
  });
});

describe('Old addresses', () => {
  it('keep leading to a renamed league, season and team, and are given to no one else', async () => {
    const parent = await league(`Stará ${stamp}`);
    const child = await season(parent.id, 'První');
    const club = await team(`Starý klub ${stamp}`, child.id);
    await syncAddresses();
    await prisma.league.update({ where: { id: parent.id }, data: { name: `Nová ${stamp}` } });
    await prisma.season.update({ where: { id: child.id }, data: { name: 'Druhá' } });
    await prisma.team.update({ where: { id: club.id }, data: { name: `Nový klub ${stamp}` } });
    const newcomer = await league(`Stará ${stamp}`);
    await syncAddresses();

    const now = `/leagues/nova-${stamp}/druha`;
    expect(await pathOf.season(child.id)).toBe(now);
    for (const old of [`/season-detail/${child.id}`, `/leagues/stara-${stamp}/prvni`, `/leagues/stara-${stamp}/druha`, `/leagues/nova-${stamp}/prvni`, `/leagues/${parent.id}/druha`, now]) {
      expect(await where(old)).toEqual({ id: child.id, path: now });
    }
    expect(await where(`/leagues/stara-${stamp}`)).toEqual({ id: parent.id, path: `/leagues/nova-${stamp}` });
    expect(await where(`/teams/stary-klub-${stamp}`)).toEqual({ id: club.id, path: `/teams/novy-klub-${stamp}` });
    expect(await pathOf.league(newcomer.id)).toBe(`/leagues/stara-${stamp}-2`);

    // Renamed back, it returns to the address it had.
    await prisma.league.update({ where: { id: parent.id }, data: { name: `Stará ${stamp}` } });
    await syncAddresses();
    expect(await pathOf.league(parent.id)).toBe(`/leagues/stara-${stamp}`);
    expect(await where(now)).toEqual({ id: child.id, path: `/leagues/stara-${stamp}/druha` });
  });

  it('follow a season into another league', async () => {
    const [from, to] = [await league(`Odkud ${stamp}`), await league(`Kam ${stamp}`)];
    const moved = await season(from.id, 'Stěhovavá');
    await syncAddresses();
    await prisma.season.update({ where: { id: moved.id }, data: { leagueId: to.id } });
    await syncAddresses();
    expect(await where(`/leagues/odkud-${stamp}/stehovava`)).toEqual({ id: moved.id, path: `/leagues/kam-${stamp}/stehovava` });
  });

  it('are free again once the record is deleted', async () => {
    const gone = await team(`Zrušený ${stamp}`);
    await syncAddresses();
    await prisma.team.delete({ where: { id: gone.id } });
    expect(await where(`/teams/zruseny-${stamp}`)).toBeNull();
    const next = await team(`Zrušený ${stamp}`);
    await syncAddresses();
    expect(await pathOf.team(next.id)).toBe(`/teams/zruseny-${stamp}`);
  });
});

describe('What an address opens', () => {
  it('a hidden season keeps its id for whoever has the link, and no readable address, even before the next pass', async () => {
    const parent = await league(`Úkryt ${stamp}`);
    const child = await season(parent.id, 'Ročník');
    const club = await team(`Ukrytí ${stamp}`, child.id);
    const rival = await team(`Soupeři ${stamp}`, child.id);
    const player = await prisma.player.create({ data: { name: `Hráč ${stamp}`, teamId: club.id } });
    const game = await prisma.game.create({ data: { seasonId: child.id, homeTeamId: club.id, awayTeamId: rival.id } });
    await syncAddresses();
    const readable = [`/leagues/ukryt-${stamp}/rocnik`, `/teams/ukryti-${stamp}`, `/players/${player.id.slice(0, 8)}`, `/games/ukryti-${stamp}-souperi-${stamp}-${game.id.slice(0, 8)}`];
    const ids = [child.id, club.id, player.id, game.id];
    for (const [i, path] of readable.entries()) expect(await where(path)).toEqual({ id: ids[i], path });

    await prisma.season.update({ where: { id: child.id }, data: { visibility: 'UNLISTED' } });
    for (const path of readable) expect(await where(path)).toBeNull();
    await syncAddresses();
    for (const path of readable) expect(await where(path)).toBeNull();
    const byId = [`/season-detail/${child.id}`, `/teams/${club.id}`, `/players/${player.id}`, `/games/${game.id}`];
    for (const [i, path] of byId.entries()) expect(await where(path)).toEqual({ id: ids[i], path });
    // Its manager still finds it, and is shown the address that works for everyone.
    expect(await where(readable[0], managerToken)).toEqual({ id: child.id, path: byId[0] });

    await prisma.season.update({ where: { id: child.id }, data: { visibility: 'PRIVATE' } });
    for (const path of [byId[0], byId[3]]) {
      expect(await where(path)).toBeNull();
      expect(await where(path, managerToken)).not.toBeNull();
      expect(await where(path, adminToken)).not.toBeNull();
    }

    await prisma.season.update({ where: { id: child.id }, data: { visibility: 'PUBLIC' } });
    await syncAddresses();
    for (const [i, path] of readable.entries()) expect(await where(byId[i])).toEqual({ id: ids[i], path });
  });

  it('a private league hides its seasons at every address', async () => {
    const parent = await league(`Zavřená ${stamp}`);
    const child = await season(parent.id, 'Ročník');
    await syncAddresses();
    await prisma.league.update({ where: { id: parent.id }, data: { visibility: 'PRIVATE' } });
    for (const path of [`/leagues/zavrena-${stamp}`, `/leagues/zavrena-${stamp}/rocnik`, `/leagues/${parent.id}`, `/leagues/${parent.id}/rocnik`, `/season-detail/${child.id}`]) {
      expect(await where(path)).toBeNull();
    }
  });

  it('a game is found by its code whatever the names say, a player only by code', async () => {
    const parent = await league(`Kódy ${stamp}`);
    const child = await season(parent.id, 'Ročník');
    const [home, away] = [await team(`Žlutí ${stamp}`, child.id), await team('⚽', child.id)];
    const game = await prisma.game.create({ data: { seasonId: child.id, homeTeamId: home.id, awayTeamId: away.id } });
    const player = await prisma.player.create({ data: { name: 'Jan Novák', teamId: home.id } });
    await syncAddresses();
    const code = game.id.slice(0, 8);
    const now = `/games/zluti-${stamp}-${code}`;
    for (const path of [now, `/games/${code}`, `/games/uplne-jine-jmeno-${code}`, `/games/${game.id}`, `/games/${game.id.toUpperCase()}`]) {
      expect(await where(path)).toEqual({ id: game.id, path: now });
    }
    const { path } = (await where(`/players/${player.id}`))!;
    expect(path).toBe(`/players/${player.id.slice(0, 8)}`);
    expect(path).not.toMatch(/novak/i);
    // Its name has no stamp to clean it up by.
    await prisma.game.delete({ where: { id: game.id } });
    await prisma.team.delete({ where: { id: away.id } });
  });

  it('an archived season still names the addresses of its teams', async () => {
    const parent = await league(`Archiv ${stamp}`);
    const child = await season(parent.id, 'Loni', { status: 'COMPLETED' });
    const [home, away] = [await team(`Archivní ${stamp}`, child.id), await team(`Archivní hosté ${stamp}`, child.id)];
    const scorer = await prisma.player.create({ data: { name: 'Střelec', teamId: home.id } });
    const game = await prisma.game.create({
      data: { seasonId: child.id, homeTeamId: home.id, awayTeamId: away.id, status: 'COMPLETED', homeScore: 2, awayScore: 1, date: new Date('2026-10-01'), confirmedAt: new Date() },
    });
    await prisma.playerGameStatistic.create({ data: { gameId: game.id, playerId: scorer.id, goals: 2 } });
    const archived = await request(app).post(`/api/seasons/${child.id}/archive`).set('Authorization', `Bearer ${managerToken}`);
    expect(archived.status).toBe(200);
    await syncAddresses();

    const table = await request(app).get(`/api/seasons/${child.id}/archived-standings`);
    expect(table.body.map((row: { team: { path: string } }) => row.team.path)).toEqual([`/teams/archivni-${stamp}`, `/teams/archivni-hoste-${stamp}`]);
    const players = await request(app).get(`/api/game-statistics/season/${child.id}/archived`);
    expect(players.body[0].player.team.path).toBe(`/teams/archivni-${stamp}`);
  });

  it('typed by hand it still works: capitals, accents, a slash at the end', async () => {
    const typed = await team(`Rakeťáci ${stamp}`);
    await syncAddresses();
    for (const path of [`/teams/Rakeťáci-${stamp}`, `/teams/${encodeURIComponent(`Rakeťáci ${stamp}`)}/`, `/TEAMS/RAKETACI-${stamp.toUpperCase()}`]) {
      expect(await where(path)).toEqual({ id: typed.id, path: `/teams/raketaci-${stamp}` });
    }
  });

  it('a tournament, its series and its games', async () => {
    const series = await prisma.tournamentSeries.create({ data: { name: `Pohár ${stamp}`, sportType: 'FOOTBALL', managerId } });
    const cup = await prisma.tournament.create({ data: { name: 'Léto 2026', seriesId: series.id } });
    const [home, away] = await Promise.all(['Modří', 'Bílí'].map((name) => prisma.tournamentTeam.create({ data: { name, tournamentId: cup.id } })));
    const game = await prisma.tournamentGame.create({ data: { tournamentId: cup.id, phase: 'GROUP', homeTeamId: home.id, awayTeamId: away.id } });
    await syncAddresses();
    const now = {
      series: `/tournaments/pohar-${stamp}`, cup: `/tournaments/pohar-${stamp}/leto-2026`, game: `/tournament/games/modri-bili-${game.id.slice(0, 8)}`,
    };
    expect(await pathOf.tournament(cup.id)).toBe(now.cup);
    for (const path of [now.series, `/tournaments/${series.id}`]) expect(await where(path)).toEqual({ id: series.id, path: now.series });
    for (const path of [now.cup, `/tournament/${cup.id}`]) expect(await where(path)).toEqual({ id: cup.id, path: now.cup });
    for (const path of [now.game, `/tournament/games/${game.id}`]) expect(await where(path)).toEqual({ id: game.id, path: now.game });

    await prisma.tournamentSeries.update({ where: { id: series.id }, data: { visibility: 'UNLISTED' } });
    await syncAddresses();
    for (const path of Object.values(now)) expect(await where(path)).toBeNull();
    for (const path of [`/tournaments/${series.id}`, `/tournament/${cup.id}`, `/tournament/games/${game.id}`]) {
      expect((await where(path))?.path).toBe(path);
    }
    await prisma.tournamentSeries.update({ where: { id: series.id }, data: { visibility: 'PRIVATE' } });
    for (const path of [`/tournaments/${series.id}`, `/tournament/${cup.id}`, `/tournament/games/${game.id}`]) expect(await where(path)).toBeNull();
  });

  it('answers "nothing here" to everything else', async () => {
    for (const path of [
      '', '/', '/teams', '/teams/', '/leagues/%', '/leagues/%E0%A4%A', `/leagues/${NO_ONE}`, `/season-detail/${NO_ONE}`, `/teams/${NO_ONE}`,
      `/players/${NO_ONE}`, `/games/${NO_ONE}`, `/tournament/${NO_ONE}`, `/tournament/games/${NO_ONE}`, '/season-detail/ahs', '/tournament/ahs',
      '/tournament/games', '/players/00000000', '/games/00000000', '/games/a-b-00000000', '/players/ffffffffffffffff', '/admin/users',
      "/teams/' OR 1=1 --", '/games/%27%29%3B-00000000', '/leagues/a/b/c', '/teams/a/b', '/dashboard/x', 'x'.repeat(600),
    ]) expect(await where(path)).toBeNull();
    expect((await request(app).get('/api/addresses/resolve')).status).toBe(404);
    expect((await request(app).get('/api/addresses/resolve?path=/teams/a&path=/teams/b')).status).toBe(404);
  });
});

it('no two players or games can share a code', async () => {
  const club = await team(`Kód ${stamp}`);
  const player = await prisma.player.create({ data: { name: 'První', teamId: club.id } });
  const twin = `${player.id.slice(0, 8)}${NO_ONE.slice(8)}`;
  await expect(prisma.player.create({ data: { id: twin, name: 'Druhý', teamId: club.id } })).rejects.toThrow();
});

it('builds the address of a game from its season', () => {
  const game = { id: '9c4ae026-0000-4000-8000-000000000000', homeTeam: { name: 'Rakeťáci' }, awayTeam: { name: 'Vylítým' } };
  expect(gamePath(game, { path: '/leagues/ahs/2026-2027' })).toBe('/games/raketaci-vylitym-9c4ae026');
  expect(gamePath(game, { path: null })).toBe(`/games/${game.id}`);
});

it('a change through the API brings the addresses up to date by itself', async () => {
  const { startAddressSync } = await import('../jobs/addressSync.js');
  const { backgroundDone } = await import('../utils/background.js');
  startAddressSync();
  await backgroundDone();
  const auth = { Authorization: `Bearer ${managerToken}` };
  const made = await request(app).post('/api/leagues').set(auth).send({ name: `Živá ${stamp}`, sportType: 'HOCKEY' });
  expect(made.status).toBe(201);
  await backgroundDone();
  expect(await pathOf.league(made.body.id)).toBe(`/leagues/ziva-${stamp}`);
  expect((await request(app).get(`/api/leagues/${made.body.id}`)).body.path).toBe(`/leagues/ziva-${stamp}`);
  await request(app).put(`/api/leagues/${made.body.id}`).set(auth).send({ name: `Živější ${stamp}`, visibility: 'PUBLIC' });
  await backgroundDone();
  expect(await pathOf.league(made.body.id)).toBe(`/leagues/zivejsi-${stamp}`);
  await request(app).put(`/api/leagues/${made.body.id}`).set(auth).send({ visibility: 'UNLISTED' });
  await backgroundDone();
  expect(await pathOf.league(made.body.id)).toBeNull();
});
