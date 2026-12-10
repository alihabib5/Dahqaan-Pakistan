import 'reflect-metadata';
import {
  type AuditPageDto,
  type ProjectDto,
  type SettingsDto,
  UpdateSettingsBodySchema,
} from '@dahqaan/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, PROJECT_A, ROOT_EMAIL, type Agent, type TestApp } from './helpers';

let t: TestApp;
let root: Agent;
beforeEach(async () => {
  t = await createTestApp();
  root = await t.signIn(ROOT_EMAIL);
});
afterEach(async () => {
  await t.app.close();
});

const NEW = {
  name: 'Seed Bank',
  type: 'programme',
  status: 'planned',
  goal: 150000,
  start: '2027-01-01',
  end: '2027-12-31',
  modules: ['funding', 'expenses'],
};
const list = async (a: Agent) => (await t.get(a, '/api/v1/projects')).body as ProjectDto[];
const settings = async () => (await t.get(root, '/api/v1/settings')).body as SettingsDto;

describe('seeding from CONFIG', () => {
  it('creates the configured projects once, with placeholders left empty', async () => {
    const names = (await list(root)).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['AgriConnect', 'KIRAN', 'The Bleak Yield']));
    const agri = (await list(root)).find((p) => p.name === 'AgriConnect');
    // [AMOUNT] and [YYYY-MM-DD] in CONFIG are unset, never invented.
    expect(agri).toMatchObject({ goal: null, start: null, end: null });
    const s = await settings();
    expect(s.version).toBe(1);
    expect(s.currency.code).toBe('PKR');
    // A second start (another instance) does not seed again.
    await t.app.close();
    t = await createTestApp({ keepData: true });
    root = await t.signIn(ROOT_EMAIL);
    expect((await list(root)).filter((p) => p.name === 'KIRAN')).toHaveLength(1);
  });
});

describe('projects', () => {
  it('creates, edits with versions, archives and restores', async () => {
    const c = await t.post(root, '/api/v1/projects').send(NEW);
    expect(c.status).toBe(201);
    const p = c.body as ProjectDto;
    expect(p).toMatchObject({ name: 'Seed Bank', goal: 150000, version: 1, archivedAt: null });
    expect(p).not.toHaveProperty('updatedBy');

    const e = await t
      .patch(root, `/api/v1/projects/${p.id}`)
      .send({ ...NEW, name: 'Seed Bank Narowal', version: 1 });
    expect(e.body).toMatchObject({ name: 'Seed Bank Narowal', version: 2 });
    const stale = await t.patch(root, `/api/v1/projects/${p.id}`).send({ ...NEW, version: 1 });
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');

    const a = await t.post(root, `/api/v1/projects/${p.id}/archive`).send({ version: 2 });
    expect(a.body.archivedAt).toEqual(expect.any(String));
    const locked = await t.patch(root, `/api/v1/projects/${p.id}`).send({ ...NEW, version: 3 });
    expect(locked.body.error.code).toBe('VALIDATION_FAILED');
    const r = await t.post(root, `/api/v1/projects/${p.id}/restore`).send({ version: 3 });
    expect(r.body).toMatchObject({ archivedAt: null, version: 4 });

    const actions = (await t.auditLog()).map((x) => x.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'project.created',
        'project.updated',
        'project.archived',
        'project.restored',
      ]),
    );
  });

  it('refuses duplicate names (any case), bad dates and fractional rupees', async () => {
    await t.post(root, '/api/v1/projects').send(NEW);
    const dup = await t.post(root, '/api/v1/projects').send({ ...NEW, name: 'seed bank' });
    expect(dup.body.error.fields).toHaveProperty('name');
    const dates = await t
      .post(root, '/api/v1/projects')
      .send({ ...NEW, name: 'X', start: '2027-02-01', end: '2027-01-01' });
    expect(dates.status).toBe(400);
    const money = await t.post(root, '/api/v1/projects').send({ ...NEW, name: 'Y', goal: 10.5 });
    expect(money.status).toBe(400);
  });

  it('refuses modules the organisation has switched off', async () => {
    // AgriConnect uses every module; archived projects do not block switching one off.
    const agri = (await list(root)).find((p) => p.name === 'AgriConnect');
    await t
      .post(root, `/api/v1/projects/${agri?.id ?? ''}/archive`)
      .send({ version: agri?.version });
    const s = await settings();
    const body = UpdateSettingsBodySchema.parse(s);
    await t
      .put(root, '/api/v1/settings')
      .send({ ...body, modules: s.modules.filter((m) => m !== 'roadmap') });
    const res = await t.post(root, '/api/v1/projects').send({ ...NEW, modules: ['roadmap'] });
    expect(res.body.error.fields).toHaveProperty('modules');
  });

  it('a grant needs a real, open project', async () => {
    await t.googleFlow('f@example.org');
    const users = (await t.get(root, '/api/v1/users')).body as {
      id: string;
      email: string;
      version: number;
    }[];
    const u = users.find((x) => x.email === 'f@example.org');
    if (!u) throw new Error('no user');
    await t.patch(root, `/api/v1/users/${u.id}`).send({ status: 'approved', version: u.version });
    const missing = await t
      .post(root, `/api/v1/users/${u.id}/roles`)
      .send({ role: 'field_officer', projectId: '01JDAHQAAN00000000000000ZZ' });
    expect(missing.body.error.fields).toHaveProperty('projectId');
  });
});

describe('who sees which projects', () => {
  it('an assigned role sees only its project; an auditor sees all; a pending account sees none', async () => {
    const fo = await t.userWithRole(root, 'fo@example.org', 'field_officer', PROJECT_A);
    expect((await list(fo)).map((p) => p.id)).toEqual([PROJECT_A]);
    const other = (await list(root)).find((p) => p.id !== PROJECT_A);
    expect((await t.get(fo, `/api/v1/projects/${other?.id ?? ''}`)).status).toBe(403);

    const aud = await t.userWithRole(root, 'aud@example.org', 'auditor');
    expect((await list(aud)).length).toBe((await list(root)).length);

    await t.googleFlow('new@example.org');
    const pending = await t.signIn('new@example.org');
    expect(await list(pending)).toEqual([]);
  });

  it('only allowed roles change projects, settings or read the audit log', async () => {
    const pm = await t.userWithRole(root, 'pm@example.org', 'project_manager', PROJECT_A);
    const aud = await t.userWithRole(root, 'aud@example.org', 'auditor');
    const s = await settings();
    const body = UpdateSettingsBodySchema.parse(s);

    expect((await t.post(pm, '/api/v1/projects').send(NEW)).status).toBe(403);
    expect(
      (await t.post(pm, `/api/v1/projects/${PROJECT_A}/archive`).send({ version: 1 })).status,
    ).toBe(403);
    expect((await t.put(pm, '/api/v1/settings').send(body)).status).toBe(403);
    expect((await t.get(pm, '/api/v1/audit')).status).toBe(403);
    // A project manager edits their own project's settings.
    const own = await t.patch(pm, `/api/v1/projects/${PROJECT_A}`).send({
      name: 'Test project A',
      type: 'other',
      status: 'active',
      goal: null,
      start: null,
      end: null,
      modules: ['funding'],
      version: 1,
    });
    expect(own.status).toBe(200);

    expect((await t.put(aud, '/api/v1/settings').send(body)).status).toBe(403);
    expect((await t.get(aud, '/api/v1/audit')).status).toBe(200);
  });
});

describe('settings', () => {
  it('saves with a version, checks the time zone and keeps modules in use', async () => {
    const s = await settings();
    const body = UpdateSettingsBodySchema.parse(s);
    const ok = await t.put(root, '/api/v1/settings').send({ ...body, paymentMethods: ['Cash'] });
    expect(ok.body).toMatchObject({ paymentMethods: ['Cash'], version: 2 });
    expect(ok.body).not.toHaveProperty('updatedBy');
    expect((await t.put(root, '/api/v1/settings').send(body)).body.error.code).toBe(
      'VERSION_CONFLICT',
    );
    const tz = await t
      .put(root, '/api/v1/settings')
      .send({ ...body, version: 2, brand: { ...s.brand, timeZone: 'Mars/Base' } });
    expect(tz.body.error.fields).toHaveProperty(['brand.timeZone']);
    const inUse = await t.put(root, '/api/v1/settings').send({ ...body, version: 2, modules: [] });
    expect(inUse.body.error.fields).toHaveProperty('modules');
    expect((await t.get(root, '/api/v1/public/brand')).body.colors.primary).toBe(
      s.brand.colors.primary,
    );
  });
});

describe('audit log', () => {
  it('pages newest first with names, filters, and hides IP hashes', async () => {
    for (const name of ['A1', 'A2', 'A3'])
      await t.post(root, '/api/v1/projects').send({ ...NEW, name });
    const first = (await t.get(root, '/api/v1/audit?action=project.created&limit=2'))
      .body as AuditPageDto;
    expect(first.entries).toHaveLength(2);
    expect(first.entries[0]?.actorName).toBeTruthy();
    expect(first.nextCursor).toBeTruthy();
    const next = (
      await t.get(
        root,
        `/api/v1/audit?action=project.created&limit=2&before=${first.nextCursor ?? ''}`,
      )
    ).body as AuditPageDto;
    expect(next.entries).toHaveLength(1);
    expect(next.nextCursor).toBeNull();
    const all = JSON.stringify((await t.get(root, '/api/v1/audit')).body);
    expect(all).not.toMatch(/ipHash|requestId/);
    expect((await t.get(root, '/api/v1/audit?limit=500')).status).toBe(400);
  });
});
