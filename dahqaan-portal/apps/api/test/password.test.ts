import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, ORIGIN, ROOT_EMAIL, type TestApp } from './helpers';

let t: TestApp;
let ipCount = 0;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.app.close();
});

const PASSWORD = 'a long passphrase';
// A fresh client address per call keeps the per-address limits out of unrelated tests.
const from = (path: string, ip = `10.9.0.${ipCount++ & 255}`) =>
  request(t.http)
    .post(`/api/v1/auth/password/${path}`)
    .set('Origin', ORIGIN)
    .set('X-Forwarded-For', ip);
const signUp = (email: string, password = PASSWORD) =>
  from('sign-up').send({ name: 'Amina', email, password });
const signIn = (email: string, password = PASSWORD, returnTo?: string) =>
  from('sign-in').send({ email, password, ...(returnTo ? { returnTo } : {}) });

async function approve(email: string) {
  const root = await t.signIn(ROOT_EMAIL);
  const users = (await t.get(root, '/api/v1/users')).body as {
    id: string;
    email: string;
    version: number;
  }[];
  const u = users.find((x) => x.email === email);
  if (!u) throw new Error('not found');
  await t.patch(root, `/api/v1/users/${u.id}`).send({ status: 'approved', version: u.version });
  return { root, id: u.id };
}

describe('email and password sign-in', { timeout: 30_000 }, () => {
  it('creates a pending account that can sign in only to the waiting page', async () => {
    const res = await signUp('amina@example.org');
    expect(res.status).toBe(202);
    const login = await signIn('Amina@Example.org', PASSWORD, '/users');
    expect(login.status).toBe(200);
    expect(login.body).toEqual({ next: '/pending' });
    const cookie = t.cookieFrom(login.headers['set-cookie'], '__Host-dq_sid') ?? '';
    expect((await t.me(cookie)).user.status).toBe('pending');
    expect((await t.get({ cookie }, '/api/v1/users')).body.error.code).toBe('NOT_APPROVED');
  });

  it('lets an approved account in, to a same-site page only', async () => {
    await signUp('amina@example.org');
    await approve('amina@example.org');
    expect((await signIn('amina@example.org', PASSWORD, '/sessions')).body).toEqual({
      next: '/sessions',
    });
    expect((await signIn('amina@example.org', PASSWORD, '//evil.example')).body).toEqual({
      next: '/',
    });
  });

  it('answers a repeated sign-up the same way and keeps the first password', async () => {
    const first = await signUp('amina@example.org');
    const second = await signUp('amina@example.org', 'an attacker passphrase');
    expect(second.status).toBe(202);
    expect(second.body).toEqual(first.body);
    expect((await signIn('amina@example.org', 'an attacker passphrase')).status).toBe(401);
    expect((await signIn('amina@example.org')).status).toBe(200);
  });

  it('gives one message for a wrong password and an unknown email', async () => {
    await signUp('amina@example.org');
    const wrong = await signIn('amina@example.org', 'not the passphrase');
    const unknown = await signIn('nobody@example.org');
    expect(wrong.status).toBe(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('cannot claim a Super Admin email with a password', async () => {
    await signUp(ROOT_EMAIL);
    expect((await signIn(ROOT_EMAIL)).status).toBe(401);
    const root = await t.signIn(ROOT_EMAIL); // Google still works for the real owner
    expect(root.me.user.status).toBe('approved');
  });

  it('keeps Google from taking over a password account', async () => {
    await signUp('amina@example.org');
    const flow = await t.googleFlow('amina@example.org');
    expect(flow.location).toBe(`${ORIGIN}/sign-in?error=SIGN_IN_FAILED`);
  });

  it('refuses suspended accounts', async () => {
    await signUp('amina@example.org');
    const { root, id } = await approve('amina@example.org');
    const me = (await t.get(root, `/api/v1/users`)).body as { id: string; version: number }[];
    const v = me.find((u) => u.id === id)?.version ?? 0;
    await t.patch(root, `/api/v1/users/${id}`).send({ status: 'suspended', version: v });
    expect((await signIn('amina@example.org')).status).toBe(401);
  });

  it('checks the origin, the input and the attempt rate', async () => {
    const noOrigin = await request(t.http)
      .post('/api/v1/auth/password/sign-in')
      .send({ email: 'a@example.org', password: 'x' });
    expect(noOrigin.body.error.code).toBe('CSRF_FAILED');
    const short = await signUp('amina@example.org', 'short');
    expect(short.body.error).toMatchObject({
      code: 'VALIDATION_FAILED',
      fields: { password: [expect.any(String)] },
    });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await signIn('amina@example.org', 'wrong guess')).status);
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });
});
