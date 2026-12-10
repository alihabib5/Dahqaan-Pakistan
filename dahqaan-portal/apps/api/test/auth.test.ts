import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, ORIGIN, ROOT_EMAIL, type TestApp } from './helpers';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.app.close();
});

describe('basics', () => {
  it('answers health checks and the public brand without sign-in', async () => {
    expect((await request(t.http).get('/api/v1/health/live')).body).toEqual({ status: 'ok' });
    expect((await request(t.http).get('/api/v1/health/ready')).status).toBe(200);
    expect((await request(t.http).get('/api/v1/public/brand')).body.colors.primary).toBe('#064925');
  });

  it('uses one error shape with a request id and no stack trace', async () => {
    const res = await request(t.http).get('/api/v1/nope').set('x-request-id', 'test-request-1');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Not found.', requestId: 'test-request-1' },
    });
    expect(res.headers['x-request-id']).toBe('test-request-1');
  });

  it('sends security headers', async () => {
    const res = await request(t.http).get('/api/v1/health/live');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'none'/);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('refuses signed-out requests', async () => {
    const res = await request(t.http).get('/api/v1/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NOT_SIGNED_IN');
  });

  it('refuses a forged session cookie', async () => {
    const res = await request(t.http).get('/api/v1/me').set('Cookie', '__Host-dq_sid=forged');
    expect(res.status).toBe(401);
  });

  it('refuses malformed JSON with the error shape', async () => {
    const root = await t.signIn(ROOT_EMAIL);
    const res = await t
      .post(root, '/api/v1/users')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('answers unknown routes and oversized bodies with the same error shape', async () => {
    const missing = await request(t.http).get('/api/v1/nothing-here');
    expect(missing.status).toBe(404);
    expect(missing.body.error).toMatchObject({ code: 'NOT_FOUND', requestId: expect.any(String) });
    const root = await t.signIn(ROOT_EMAIL);
    const big = await t
      .post(root, '/api/v1/users')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ note: 'x'.repeat(200_000) }));
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('Google sign-in', () => {
  it('sends a new person to the approval page with nothing visible', async () => {
    const flow = await t.googleFlow('new@example.org');
    expect(flow.location).toBe(`${ORIGIN}/pending`);
    const me = await t.me(flow.cookie ?? '');
    expect(me.user.status).toBe('pending');
    expect(me.user.grants).toEqual([]);
    const users = await request(t.http)
      .get('/api/v1/users')
      .set('Cookie', flow.cookie ?? '');
    expect(users.body.error.code).toBe('NOT_APPROVED');
  });

  it('sets a Secure, HttpOnly, SameSite=Lax host-only cookie', async () => {
    const start = await request(t.http).get('/api/v1/auth/google/start');
    expect(String(start.headers['set-cookie'])).toMatch(
      /__Host-dq_oidc=.*; Path=\/; .*HttpOnly; Secure; SameSite=Lax/,
    );
  });

  it('refuses a callback without the browser-bound state cookie (login CSRF)', async () => {
    const flow = await t.googleFlow('a@example.org');
    const again = await request(t.http)
      .get('/api/v1/auth/google/callback')
      .query({ code: flow.code, state: flow.state });
    expect(again.headers.location).toBe(`${ORIGIN}/sign-in?error=SIGN_IN_FAILED`);
  });

  it('refuses to reuse a state (replay)', async () => {
    const flow = await t.googleFlow('a@example.org');
    const replay = await request(t.http)
      .get('/api/v1/auth/google/callback')
      .query({ code: flow.code, state: flow.state })
      .set('Cookie', flow.oidc);
    expect(replay.headers.location).toBe(`${ORIGIN}/sign-in?error=SIGN_IN_FAILED`);
    expect(replay.headers['set-cookie']?.toString() ?? '').not.toMatch(/__Host-dq_sid=[^;]/);
  });

  it('refuses a token whose nonce does not match', async () => {
    t.idp.forgeNonce = 'someone-elses-nonce';
    const flow = await t.googleFlow('a@example.org');
    expect(flow.location).toBe(`${ORIGIN}/sign-in?error=SIGN_IN_FAILED`);
    expect(flow.cookie).toBeUndefined();
  });

  it('refuses an unverified Google email', async () => {
    const flow = await t.googleFlow('a@example.org', { emailVerified: false });
    expect(flow.location).toBe(`${ORIGIN}/sign-in?error=SIGN_IN_FAILED`);
  });

  it('refuses a second Google account using a known email', async () => {
    await t.googleFlow('a@example.org');
    const flow = await t.googleFlow('a@example.org', { sub: 'another-sub' });
    expect(flow.location).toBe(`${ORIGIN}/sign-in?error=SIGN_IN_FAILED`);
  });

  it('only returns to same-site paths after sign-in', async () => {
    const root = await t.signIn(ROOT_EMAIL);
    const officer = await t.userWithRole(root, 'f@example.org', 'auditor');
    expect(officer.me.user.status).toBe('approved');
    expect((await t.googleFlow('f@example.org', { returnTo: '//evil.example' })).location).toBe(
      `${ORIGIN}/`,
    );
    expect(
      (await t.googleFlow('f@example.org', { returnTo: 'https://evil.example' })).location,
    ).toBe(`${ORIGIN}/`);
    expect((await t.googleFlow('f@example.org', { returnTo: '/\\evil.example' })).location).toBe(
      `${ORIGIN}/`,
    );
    expect((await t.googleFlow('f@example.org', { returnTo: '/reports?x=1' })).location).toBe(
      `${ORIGIN}/reports?x=1`,
    );
  });

  it('rate-limits sign-in attempts per address', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 11; i++)
      codes.push((await request(t.http).get('/api/v1/auth/google/start')).status);
    expect(codes.slice(0, 10).every((c) => c === 302)).toBe(true);
    expect(codes[10]).toBe(429);
  });

  it('records sign-ins and failures in the audit log without personal data', async () => {
    await t.googleFlow('a@example.org');
    await t.googleFlow('b@example.org', { emailVerified: false });
    const log = await t.deps.auditRepository.list();
    expect(log.map((e) => e.action)).toEqual(
      expect.arrayContaining(['auth.signed_in', 'auth.sign_in_failed']),
    );
    expect(JSON.stringify(log)).not.toMatch(/example\.org/);
  });

  it('signs out and ends the session', async () => {
    const flow = await t.googleFlow('a@example.org');
    const me = await t.me(flow.cookie ?? '');
    const agent = { cookie: flow.cookie ?? '', csrf: me.csrfToken };
    expect((await t.post(agent, '/api/v1/auth/logout')).status).toBe(204);
    expect((await t.get(agent, '/api/v1/me')).status).toBe(401);
  });
});

describe('CSRF', () => {
  it('refuses a change without our Origin', async () => {
    const root = await t.signIn(ROOT_EMAIL);
    const res = await request(t.http)
      .post('/api/v1/auth/logout')
      .set('Cookie', root.cookie)
      .set('X-CSRF-Token', root.csrf);
    expect(res.body.error.code).toBe('CSRF_FAILED');
    const evil = await request(t.http)
      .post('/api/v1/auth/logout')
      .set('Cookie', root.cookie)
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', root.csrf);
    expect(evil.body.error.code).toBe('CSRF_FAILED');
  });

  it('refuses a change without the session CSRF token', async () => {
    const root = await t.signIn(ROOT_EMAIL);
    const res = await t.post({ cookie: root.cookie, csrf: 'wrong' }, '/api/v1/auth/logout');
    expect(res.body.error.code).toBe('CSRF_FAILED');
  });
});

describe('admin sign-in', () => {
  it('lets an approved Super Admin straight in, with no second step in the portal', async () => {
    const flow = await t.googleFlow(ROOT_EMAIL, { returnTo: '/users' });
    expect(flow.location).toBe(`${ORIGIN}/users`);
    expect((await t.get({ cookie: flow.cookie ?? '' }, '/api/v1/users')).status).toBe(200);
  });
});
