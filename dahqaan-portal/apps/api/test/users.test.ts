import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { CONTROLLERS } from '../src/app.module';
import type { SessionDto, UserDto } from '@dahqaan/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCESS_KEY } from '../src/auth/access.decorators';
import { AccessGuard } from '../src/auth/access.guard';
import { countSuperAdmins } from '../src/users/domain/user';
import { createTestApp, PROJECT_A, ROOT_EMAIL, type Agent, type TestApp } from './helpers';
import { PostgresUsersRepository } from '../src/users/adapters/postgres-users.repository';

let t: TestApp;
let root: Agent;
beforeEach(async () => {
  t = await createTestApp();
  root = await t.signIn(ROOT_EMAIL);
});
afterEach(async () => {
  await t.app.close();
});

const userByEmail = async (agent: Agent, email: string): Promise<UserDto> => {
  const users = (await t.get(agent, '/api/v1/users')).body as UserDto[];
  const u = users.find((x) => x.email === email);
  if (!u) throw new Error(`no user ${email}`);
  return u;
};

describe('deny by default', () => {
  it('every route declares who may call it', () => {
    const reflector = new Reflector();
    const missing: string[] = [];
    for (const controller of CONTROLLERS) {
      const proto = controller.prototype as unknown as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = proto[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        if (!Reflect.getMetadata('path', handler)) continue; // private helper, not a route
        if (!reflector.getAllAndOverride(ACCESS_KEY, [handler, controller]))
          missing.push(`${controller.name}.${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('the guard refuses a route with no access rule', async () => {
    const guard = new AccessGuard(new Reflector(), null as never, null as never, t.deps.env);
    const context = {
      getHandler: () => () => undefined,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({}) }),
    };
    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      code: 'NOT_ALLOWED',
    });
  });
});

describe('approval', () => {
  it('approves a pending account, refusing a stale version', async () => {
    await t.googleFlow('new@example.org');
    const pending = await userByEmail(root, 'new@example.org');
    const ok = await t
      .patch(root, `/api/v1/users/${pending.id}`)
      .send({ status: 'approved', version: pending.version });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('approved');
    const stale = await t
      .patch(root, `/api/v1/users/${pending.id}`)
      .send({ status: 'suspended', version: pending.version });
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
  });

  it('refuses moves the status rules do not allow', async () => {
    await t.googleFlow('new@example.org');
    const pending = await userByEmail(root, 'new@example.org');
    const approved = (
      await t
        .patch(root, `/api/v1/users/${pending.id}`)
        .send({ status: 'approved', version: pending.version })
    ).body as UserDto;
    const again = await t
      .patch(root, `/api/v1/users/${pending.id}`)
      .send({ status: 'approved', version: approved.version });
    expect(again.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('suspending ends every session and blocks sign-in', async () => {
    const officer = await t.userWithRole(root, 'f@example.org', 'field_officer', PROJECT_A);
    const u = await userByEmail(root, 'f@example.org');
    await t.patch(root, `/api/v1/users/${u.id}`).send({ status: 'suspended', version: u.version });
    expect((await t.get(officer, '/api/v1/me')).status).toBe(401);
    const flow = await t.googleFlow('f@example.org');
    expect(flow.location).toMatch(/sign-in\?error=SIGN_IN_FAILED$/);
  });

  it('validates ids and bodies', async () => {
    expect((await t.get(root, '/api/v1/users/not-an-id')).body.error.code).toBe(
      'VALIDATION_FAILED',
    );
    expect((await t.get(root, '/api/v1/users/01JDAHQAAN000000000000000Z')).body.error.code).toBe(
      'NOT_FOUND',
    );
    const u = await userByEmail(root, ROOT_EMAIL);
    const bad = await t
      .patch(root, `/api/v1/users/${u.id}`)
      .send({ status: 'deleted', version: 1 });
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('roles', () => {
  it('a new role signs the person out so it applies at once', async () => {
    const officer = await t.userWithRole(root, 'f@example.org', 'field_officer', PROJECT_A);
    const u = await userByEmail(root, 'f@example.org');
    await t
      .post(root, `/api/v1/users/${u.id}/roles`)
      .send({ role: 'finance_officer', projectId: PROJECT_A });
    expect((await t.get(officer, '/api/v1/me')).status).toBe(401);
    const again = await t.signIn('f@example.org');
    expect(again.me.user.grants.map((g) => g.role).sort()).toEqual([
      'field_officer',
      'finance_officer',
    ]);
  });

  it('checks role scope: org-wide roles take no project, project roles need one', async () => {
    await t.googleFlow('a@example.org');
    const u = await userByEmail(root, 'a@example.org');
    expect(
      (
        await t
          .post(root, `/api/v1/users/${u.id}/roles`)
          .send({ role: 'auditor', projectId: PROJECT_A })
      ).body.error.code,
    ).toBe('VALIDATION_FAILED');
    expect(
      (
        await t
          .post(root, `/api/v1/users/${u.id}/roles`)
          .send({ role: 'finance_officer', projectId: null })
      ).body.error.code,
    ).toBe('VALIDATION_FAILED');
  });

  it('granting the same role twice is harmless', async () => {
    await t.userWithRole(root, 'a@example.org', 'auditor');
    const u = await userByEmail(root, 'a@example.org');
    const res = await t
      .post(root, `/api/v1/users/${u.id}/roles`)
      .send({ role: 'auditor', projectId: null });
    expect(res.body.grants).toHaveLength(1);
  });

  it('revokes a role and records it', async () => {
    await t.userWithRole(root, 'a@example.org', 'auditor');
    const u = await userByEmail(root, 'a@example.org');
    const grant = u.grants[0];
    const res = await t.del(root, `/api/v1/users/${u.id}/roles/${grant?.id ?? ''}`);
    expect(res.status).toBe(200);
    expect(res.body.grants).toEqual([]);
    const actions = (await t.auditLog()).map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining(['role.granted', 'role.revoked', 'user.approved']),
    );
  });

  it('nobody changes their own account or roles', async () => {
    const self = await userByEmail(root, ROOT_EMAIL);
    expect(
      (
        await t
          .post(root, `/api/v1/users/${self.id}/roles`)
          .send({ role: 'auditor', projectId: null })
      ).body.error.code,
    ).toBe('OWN_ACCOUNT');
    expect(
      (
        await t
          .patch(root, `/api/v1/users/${self.id}`)
          .send({ status: 'suspended', version: self.version })
      ).body.error.code,
    ).toBe('OWN_ACCOUNT');
  });

  it('an Org Admin manages other users but never Super Admins', async () => {
    const admin = await t.userWithRole(root, 'admin@example.org', 'org_admin');
    const self = await userByEmail(root, ROOT_EMAIL);
    await t.googleFlow('new@example.org');
    const pending = await userByEmail(admin, 'new@example.org');
    expect(
      (
        await t
          .patch(admin, `/api/v1/users/${pending.id}`)
          .send({ status: 'approved', version: pending.version })
      ).status,
    ).toBe(200);
    expect(
      (
        await t
          .post(admin, `/api/v1/users/${pending.id}/roles`)
          .send({ role: 'super_admin', projectId: null })
      ).body.error.code,
    ).toBe('NOT_ALLOWED');
    expect(
      (
        await t
          .patch(admin, `/api/v1/users/${self.id}`)
          .send({ status: 'suspended', version: self.version })
      ).body.error.code,
    ).toBe('NOT_ALLOWED');
    expect((await t.get(admin, `/api/v1/users/${self.id}/sessions`)).body.error.code).toBe(
      'NOT_ALLOWED',
    );
  });

  it('two Super Admins removing each other at the same moment leave one (last Super Admin rule)', async () => {
    const second = await t.userWithRole(root, 'second@example.org', 'super_admin');
    const rootUser = await userByEmail(root, ROOT_EMAIL);
    const secondUser = await userByEmail(root, 'second@example.org');
    const rootGrant = rootUser.grants.find((g) => g.role === 'super_admin')?.id ?? '';
    const secondGrant = secondUser.grants.find((g) => g.role === 'super_admin')?.id ?? '';
    const [a, b] = await Promise.all([
      t.del(root, `/api/v1/users/${secondUser.id}/roles/${secondGrant}`),
      t.del(second, `/api/v1/users/${rootUser.id}/roles/${rootGrant}`),
    ]);
    // The winner's change also signs the loser out, so the loser sees either the rule or a lost session.
    expect([a.status, b.status].sort()).toEqual([200, expect.any(Number)]);
    const loser = a.status === 200 ? b : a;
    expect(['LAST_SUPER_ADMIN', 'NOT_SIGNED_IN']).toContain(loser.body.error.code);
    const repo = new PostgresUsersRepository(t.db);
    expect(countSuperAdmins(await repo.listUsers(), await repo.listGrants())).toBe(1);
  });
});

describe('role-based access to user management', () => {
  const cases: [string, string, string | null][] = [
    ['project manager', 'project_manager', PROJECT_A],
    ['finance officer', 'finance_officer', PROJECT_A],
    ['field officer', 'field_officer', PROJECT_A],
    ['auditor', 'auditor', null],
  ];
  for (const [label, role, project] of cases) {
    it(`a ${label} cannot list, approve or grant`, async () => {
      const agent = await t.userWithRole(root, `${role}@example.org`, role, project);
      const self = await userByEmail(root, ROOT_EMAIL);
      expect((await t.get(agent, '/api/v1/users')).body.error.code).toBe('NOT_ALLOWED');
      expect((await t.get(agent, `/api/v1/users/${self.id}`)).body.error.code).toBe('NOT_ALLOWED');
      expect(
        (await t.patch(agent, `/api/v1/users/${self.id}`).send({ status: 'suspended', version: 1 }))
          .body.error.code,
      ).toBe('NOT_ALLOWED');
      expect(
        (
          await t
            .post(agent, `/api/v1/users/${self.id}/roles`)
            .send({ role: 'auditor', projectId: null })
        ).body.error.code,
      ).toBe('NOT_ALLOWED');
      expect((await t.get(agent, `/api/v1/users/${self.id}/sessions`)).body.error.code).toBe(
        'NOT_ALLOWED',
      );
    });
  }
});

describe('sessions', () => {
  it('lists your sessions and signs out the others', async () => {
    const other = await t.signIn(ROOT_EMAIL);
    const list = (await t.get(root, '/api/v1/sessions')).body as SessionDto[];
    expect(list).toHaveLength(2);
    expect(list.filter((s) => s.current)).toHaveLength(1);
    expect((await t.post(root, '/api/v1/sessions/revoke-others')).body).toEqual({ revoked: 1 });
    expect((await t.get(other, '/api/v1/me')).status).toBe(401);
    expect((await t.get(root, '/api/v1/me')).status).toBe(200);
  });

  it("you cannot end someone else's session through your own list (IDOR)", async () => {
    const officer = await t.userWithRole(root, 'f@example.org', 'field_officer', PROJECT_A);
    const rootSession = ((await t.get(root, '/api/v1/sessions')).body as SessionDto[])[0]?.id ?? '';
    expect((await t.del(officer, `/api/v1/sessions/${rootSession}`)).status).toBe(404);
    expect((await t.get(root, '/api/v1/me')).status).toBe(200);
  });

  it('an admin can end another user’s session', async () => {
    const officer = await t.userWithRole(root, 'f@example.org', 'field_officer', PROJECT_A);
    const u = await userByEmail(root, 'f@example.org');
    const sessions = (await t.get(root, `/api/v1/users/${u.id}/sessions`)).body as SessionDto[];
    expect(sessions).toHaveLength(1);
    expect(
      (await t.del(root, `/api/v1/users/${u.id}/sessions/${sessions[0]?.id ?? ''}`)).status,
    ).toBe(204);
    expect((await t.get(officer, '/api/v1/me')).status).toBe(401);
  });
});
