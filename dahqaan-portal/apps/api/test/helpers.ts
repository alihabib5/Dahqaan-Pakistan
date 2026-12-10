import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { parsePortalConfig } from '@dahqaan/config';
import type { MeDto } from '@dahqaan/shared';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PostgresAuditRepository } from '../src/audit/adapters/postgres-audit.repository';
import type { IdentityProvider, VerifiedIdentity } from '../src/auth/identity-provider';
import { configureApp } from '../src/configure-app';
import { loadEnv } from '../src/env';
import { PostgresProjectsRepository } from '../src/projects/adapters/postgres-projects.repository';
import { testDb } from './db';

export const ORIGIN = 'https://portal.test';
export const ROOT_EMAIL = 'root@example.org';
export const PROJECT_A = '01JDAHQAAN0000000000000001';

/** Stands in for Google: the code is the key of an identity registered by the test. */
export class FakeIdentityProvider implements IdentityProvider {
  readonly identities = new Map<string, Omit<VerifiedIdentity, 'nonce'>>();
  readonly nonces = new Map<string, string>();
  /** When set, the next exchange returns this nonce instead of the real one. */
  forgeNonce: string | null = null;

  authUrl({ state, nonce }: { state: string; nonce: string }): string {
    this.nonces.set(state, nonce);
    return `https://accounts.example/auth?state=${state}`;
  }

  exchange(code: string): Promise<VerifiedIdentity> {
    const identity = this.identities.get(code);
    if (!identity) return Promise.reject(new Error('unknown code'));
    const nonce = this.forgeNonce ?? [...this.nonces.values()].at(-1) ?? null;
    this.forgeNonce = null;
    return Promise.resolve({ ...identity, nonce });
  }
}

export interface Agent {
  cookie: string;
  csrf: string;
  me: MeDto;
}

/** keepData: start a second app on the same database, like another server instance. */
export async function createTestApp({ keepData = false } = {}) {
  const env = loadEnv({
    NODE_ENV: 'test',
    APP_ORIGIN: ORIGIN,
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
    HASH_SECRET: 'x'.repeat(32),
    DATABASE_URL: 'postgresql://unused-in-tests',
  });
  const db = await testDb(keepData);
  const text = readFileSync(join(__dirname, '../../../portal.config.yaml'), 'utf8').replace(
    /^SUPER_ADMIN_EMAILS:.*$/m,
    `SUPER_ADMIN_EMAILS: [${ROOT_EMAIL}]`,
  );
  const deps = {
    env,
    config: parsePortalConfig(text),
    db,
    identityProvider: new FakeIdentityProvider(),
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.create(deps)] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  configureApp(app);
  await app.init();
  // A fixed project id that role tests can grant against (the seeded ones get random ids).
  const at = new Date().toISOString();
  if (!keepData)
    await new PostgresProjectsRepository(db).insert({
      id: PROJECT_A,
      name: 'Test project A',
      type: 'other',
      status: 'active',
      goal: null,
      start: null,
      end: null,
      modules: ['funding'],
      archivedAt: null,
      createdAt: at,
      updatedAt: at,
      updatedBy: null,
      version: 1,
    });
  /** Every audit entry, newest first. */
  const auditLog = () => new PostgresAuditRepository(db).list({ limit: 1000 });
  const http = app.getHttpServer() as App;
  const idp = deps.identityProvider;
  let flowCount = 0;

  const cookieFrom = (setCookie: string[] | string | undefined, name: string): string | undefined =>
    ([] as string[])
      .concat(setCookie ?? [])
      .find((c) => c.startsWith(`${name}=`))
      ?.split(';')[0];

  /** Runs the whole Google flow; returns the redirect target and the session cookie, if any. */
  async function googleFlow(
    email: string,
    opts: { returnTo?: string; emailVerified?: boolean; sub?: string } = {},
  ) {
    const code = `code-${email}`;
    idp.identities.set(code, {
      sub: opts.sub ?? `sub-${email}`,
      email,
      emailVerified: opts.emailVerified ?? true,
      name: email.split('@')[0] ?? email,
    });
    // A fresh client address per flow keeps the sign-in rate limit out of unrelated tests.
    const ip = `10.0.${flowCount >> 8}.${flowCount++ & 255}`;
    const start = await request(http)
      .get('/api/v1/auth/google/start')
      .set('X-Forwarded-For', ip)
      .query(opts.returnTo ? { returnTo: opts.returnTo } : {});
    const state = new URL(String(start.headers.location)).searchParams.get('state') ?? '';
    const oidc = cookieFrom(start.headers['set-cookie'], '__Host-dq_oidc') ?? '';
    const cb = await request(http)
      .get('/api/v1/auth/google/callback')
      .query({ code, state })
      .set('Cookie', oidc)
      .set('X-Forwarded-For', ip);
    return {
      location: String(cb.headers.location),
      cookie: cookieFrom(cb.headers['set-cookie'], '__Host-dq_sid'),
      state,
      oidc,
      code,
    };
  }

  async function me(cookie: string): Promise<MeDto> {
    return (await request(http).get('/api/v1/me').set('Cookie', cookie)).body as MeDto;
  }

  const post = (agent: Pick<Agent, 'cookie' | 'csrf'>, path: string) =>
    request(http)
      .post(path)
      .set('Cookie', agent.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', agent.csrf);
  const patch = (agent: Pick<Agent, 'cookie' | 'csrf'>, path: string) =>
    request(http)
      .patch(path)
      .set('Cookie', agent.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', agent.csrf);
  const put = (agent: Pick<Agent, 'cookie' | 'csrf'>, path: string) =>
    request(http)
      .put(path)
      .set('Cookie', agent.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', agent.csrf);
  const del = (agent: Pick<Agent, 'cookie' | 'csrf'>, path: string) =>
    request(http)
      .delete(path)
      .set('Cookie', agent.cookie)
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', agent.csrf);
  const get = (agent: Pick<Agent, 'cookie'>, path: string) =>
    request(http).get(path).set('Cookie', agent.cookie);

  async function signIn(email: string): Promise<Agent> {
    const flow = await googleFlow(email);
    if (!flow.cookie) throw new Error(`sign-in failed: ${flow.location}`);
    const found = await me(flow.cookie);
    return { cookie: flow.cookie, csrf: found.csrfToken, me: found };
  }

  /** Root grants a role (approving first if needed); returns the target's signed-in agent. */
  async function userWithRole(
    root: Agent,
    email: string,
    role: string,
    projectId: string | null = null,
  ): Promise<Agent> {
    await googleFlow(email);
    const users = (await get(root, '/api/v1/users')).body as MeDto['user'][];
    const target = users.find((u) => u.email === email);
    if (!target) throw new Error('user not found');
    if (target.status === 'pending')
      await patch(root, `/api/v1/users/${target.id}`).send({
        status: 'approved',
        version: target.version,
      });
    const g = await post(root, `/api/v1/users/${target.id}/roles`).send({ role, projectId });
    if (g.status !== 201) throw new Error(`grant failed: ${JSON.stringify(g.body)}`);
    return signIn(email);
  }

  return {
    app,
    http,
    deps,
    db,
    auditLog,
    cookieFrom,
    idp,
    googleFlow,
    signIn,
    userWithRole,
    me,
    get,
    post,
    patch,
    put,
    del,
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
