import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';
import app from '../app.js';
import prisma from '../config/database.js';
import { resetAuthLimits } from '../controllers/authController.js';
import { emailService } from '../services/emailService.js';
import { createLimiter } from '../services/rateLimit.js';
import { clientIp } from '../utils/clientIp.js';

const stamp = Date.now();
const PASSWORD = 'password123';
const sent = jest.spyOn(emailService, 'sendEmail').mockResolvedValue(true);

let counter = 0;
const account = async (role: 'ADMIN' | 'USER' = 'USER') => {
  const email = `limits-${counter++}-${stamp}@test.com`;
  const user = await prisma.user.create({
    data: { email, password: await bcrypt.hash(PASSWORD, 4), name: 'Limits', role, emailVerified: true },
  });
  return { id: user.id, email };
};

const login = (email: string, password: string, ip?: string) => {
  const req = request(app).post('/api/auth/login');
  return (ip ? req.set('X-Real-IP', ip) : req).send({ email, password });
};
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const me = async (token: string) => (await request(app).get('/api/auth/me').set(auth(token))).status;
const times = async (count: number, run: (index: number) => PromiseLike<{ status: number }>) => {
  const statuses: number[] = [];
  for (let index = 0; index < count; index++) statuses.push((await run(index)).status);
  return statuses;
};

const onRailway = process.env.RAILWAY_PROJECT_ID;
beforeEach(() => {
  resetAuthLimits();
  sent.mockClear();
  delete process.env.RAILWAY_PROJECT_ID;
});

afterAll(async () => {
  if (onRailway !== undefined) process.env.RAILWAY_PROJECT_ID = onRailway;
  await prisma.user.deleteMany({ where: { email: { contains: `-${stamp}@test.com` } } });
  sent.mockRestore();
  await prisma.$disconnect();
});

describe('wrong passwords', () => {
  it('stop being answered after ten, even when the eleventh is right', async () => {
    const { email } = await account();
    expect(new Set(await times(10, (index) => login(email, `wrong-${index}`)))).toEqual(new Set([401]));
    const res = await login(email, PASSWORD);
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ code: 'TOO_MANY_ATTEMPTS', minutes: 15 });
    // Someone else at the same address is not held back.
    expect((await login((await account()).email, PASSWORD)).status).toBe(200);
  });

  it('cannot slip past by being sent all at once', async () => {
    const { email } = await account();
    const answers = await Promise.all(Array.from({ length: 25 }, (_, index) => login(email, `wrong-${index}`)));
    expect(answers.filter((res) => res.status === 401)).toHaveLength(10);
  });

  it('are forgotten once the right one is given', async () => {
    const { email } = await account();
    await times(9, () => login(email, 'wrong'));
    expect((await login(email, PASSWORD)).status).toBe(200);
    expect(new Set(await times(9, () => login(email, 'wrong')))).toEqual(new Set([401]));
  });

  it('answer the same for an address without an account', async () => {
    const statuses = await times(11, () => login(`nobody-${stamp}@test.com`, 'wrong'));
    expect(statuses).toEqual([...Array(10).fill(401), 429]);
  });

  it('do not lock the owner out when a stranger makes them', async () => {
    process.env.RAILWAY_PROJECT_ID = 'test';
    const { email } = await account();
    await times(11, () => login(email, 'wrong', '203.0.113.7'));
    expect((await login(email, PASSWORD, '203.0.113.7')).status).toBe(429);
    expect((await login(email, PASSWORD, '203.0.113.8')).status).toBe(200);
  });

  it('are limited per visitor across accounts, and signing in does not count', async () => {
    const { email } = await account();
    await times(60, () => login(email, PASSWORD));
    const statuses = await times(51, (index) => login(`many-${index}-${stamp}@test.com`, 'wrong'));
    expect(statuses).toEqual([...Array(50).fill(401), 429]);
  });
});

describe("the visitor's address", () => {
  const from = (header: string | undefined, ip = '10.0.0.1') => clientIp({ headers: { 'x-real-ip': header }, ip });

  it('is X-Real-IP on Railway and nowhere else', () => {
    expect(from('203.0.113.7')).toBe('10.0.0.1');
    process.env.RAILWAY_PROJECT_ID = 'test';
    expect(from('203.0.113.7')).toBe('203.0.113.7');
    expect(from('2001:db8::1')).toBe('2001:db8::1');
    expect(from('not an address')).toBe('10.0.0.1');
    expect(from(undefined)).toBe('10.0.0.1');
  });
});

describe('the limiter', () => {
  it('gives tries back as the window passes', () => {
    const limiter = createLimiter(2, 1000);
    const start = Date.now();
    expect([limiter.take('a', start), limiter.take('a', start + 500), limiter.take('a', start + 900)]).toEqual([true, true, false]);
    expect(limiter.take('b', start + 900)).toBe(true);
    expect(limiter.take('a', start + 1001)).toBe(true);
    expect(limiter.take('a', start + 1002)).toBe(false);
  });
});

describe('mail anyone can ask for', () => {
  it('is sent five times an hour to one address', async () => {
    const { email } = await account();
    const ask = () => request(app).post('/api/auth/forgot-password').send({ email });
    expect(await times(6, ask)).toEqual([200, 200, 200, 200, 200, 429]);
    expect(sent).toHaveBeenCalledTimes(5);
  });

  it('does not tell a missing account apart', async () => {
    const ask = (path: string) => () => request(app).post(`/api/auth/${path}`).send({ email: `nobody-${stamp}@test.com` });
    expect(await times(6, ask('forgot-password'))).toEqual([200, 200, 200, 200, 200, 429]);
    expect(await times(6, ask('resend-activation'))).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it('is limited per visitor too', async () => {
    const statuses = await times(31, (index) =>
      request(app).post('/api/auth/forgot-password').send({ email: `mail-${index}-${stamp}@test.com` }));
    expect(statuses).toEqual([...Array(30).fill(200), 429]);
  });
});

describe('a new password', () => {
  it('needs six characters wherever it is set', async () => {
    const admin = await account('ADMIN');
    const { email, id } = await account();
    const adminToken = (await login(admin.email, PASSWORD)).body.token;
    const token = (await login(email, PASSWORD)).body.token;
    const answers = await Promise.all([
      request(app).post('/api/auth/register').send({ email: `short-${stamp}@test.com`, password: '12345', name: 'Short' }),
      request(app).put('/api/auth/profile').set(auth(token)).send({ password: '12345', currentPassword: PASSWORD }),
      request(app).post('/api/auth/users').set(auth(adminToken)).send({ email: `short-${stamp}@test.com`, password: '12345', name: 'Short' }),
      request(app).put(`/api/auth/users/${id}`).set(auth(adminToken)).send({ password: '12345' }),
      request(app).post('/api/auth/reset-password/any').send({ password: '12345' }),
    ]);
    expect(answers.map((res) => [res.status, res.body.code])).toEqual(Array(5).fill([400, 'WEAK_PASSWORD']));
  });

  it('ends every sign-in from before when it comes from a reset link', async () => {
    const { email, id } = await account();
    const [phone, laptop] = [(await login(email, PASSWORD)).body.token, (await login(email, PASSWORD)).body.token];
    await request(app).post('/api/auth/forgot-password').send({ email });
    const { passwordResetToken } = await prisma.user.findUniqueOrThrow({ where: { id } });
    await times(11, () => login(email, 'wrong'));
    expect((await request(app).post(`/api/auth/reset-password/${passwordResetToken}`).send({ password: 'brand-new' })).status).toBe(200);
    expect([await me(phone), await me(laptop)]).toEqual([401, 401]);
    // The wrong tries before the reset do not keep the owner out.
    const again = await login(email, 'brand-new');
    expect(again.status).toBe(200);
    expect(await me(again.body.token)).toBe(200);
    expect(again.body.user).not.toHaveProperty('sessionVersion');
  });

  it('asks for the current one in the profile and keeps that device signed in', async () => {
    const { email } = await account();
    const [here, elsewhere] = [(await login(email, PASSWORD)).body.token, (await login(email, PASSWORD)).body.token];
    const change = (body: object) => request(app).put('/api/auth/profile').set(auth(here)).send(body);
    expect((await change({ password: 'brand-new' })).body.code).toBe('WRONG_PASSWORD');
    expect((await change({ password: 'brand-new', currentPassword: 'wrong' })).body.code).toBe('WRONG_PASSWORD');
    expect(await me(here)).toBe(200);

    const done = await change({ password: 'brand-new', currentPassword: PASSWORD });
    expect(done.status).toBe(200);
    expect([await me(done.body.token), await me(here), await me(elsewhere)]).toEqual([200, 401, 401]);
    // Anything else in the profile needs no password and hands out no token.
    const renamed = await request(app).put('/api/auth/profile').set(auth(done.body.token)).send({ name: 'Renamed' });
    expect(renamed.body).toMatchObject({ user: { name: 'Renamed' } });
    expect(renamed.body).not.toHaveProperty('token');
  });

  it('ends sign-ins when an admin sets it, and a public page then sees a visitor', async () => {
    const admin = await account('ADMIN');
    const { email, id } = await account();
    const league = await prisma.league.create({
      data: { name: `Limits ${stamp}`, sportType: 'HOCKEY', managerId: id, visibility: 'PRIVATE' },
    });
    const token = (await login(email, PASSWORD)).body.token;
    const open = async () => (await request(app).get(`/api/leagues/${league.id}`).set(auth(token))).status;
    expect(await open()).toBe(200);
    await request(app).put(`/api/auth/users/${id}`).set(auth((await login(admin.email, PASSWORD)).body.token)).send({ password: 'brand-new' });
    expect([await me(token), await open()]).toEqual([401, 404]);
    await prisma.league.delete({ where: { id: league.id } });
  });

  it('leaves everyone signed in from before the release alone', async () => {
    const { id } = await account();
    expect(await me(jwt.sign({ userId: id }, process.env.JWT_SECRET!))).toBe(200);
  });
});
