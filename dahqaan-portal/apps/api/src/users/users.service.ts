import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { PortalConfig } from '@dahqaan/config';
import { can, type GrantRoleBody, type UserDto, type UserStatus } from '@dahqaan/shared';
import { ulid } from 'ulid';
import { AuditService } from '../audit/audit.service';
import { SessionService } from '../auth/session.service';
import type { VerifiedIdentity } from '../auth/identity-provider';
import { AppError } from '../common/app-error';
import { ProjectsService } from '../projects/projects.service';
import type { RequestContext } from '../common/request-context';
import { withLock, type KvStore } from '../infra/kv';
import { KV, PORTAL_CONFIG, USERS_REPOSITORY } from '../tokens';
import {
  activeGrants,
  assertGrantScope,
  assertStatusMove,
  countSuperAdmins,
  hasRole,
  type Grant,
  type User,
} from './domain/user';
import type { UsersRepository } from './users.repository';

/** One lock for every change that could affect the "last Super Admin" rule. */
const LOCK = 'users';

export const toUserDto = (user: User, grants: readonly Grant[]): UserDto => ({
  id: user.id,
  email: user.email,
  name: user.name,
  status: user.status,
  createdAt: user.createdAt,
  version: user.version,
  grants: activeGrants(grants).map((g) => ({
    id: g.id,
    role: g.role,
    projectId: g.projectId,
    grantedBy: g.grantedBy,
    grantedAt: g.grantedAt,
  })),
});

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly repo: UsersRepository,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(PORTAL_CONFIG) private readonly config: PortalConfig,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly projects: ProjectsService,
  ) {}

  /** Creates the Super Admins named in CONFIG, once. They bind to a Google account on first sign-in. */
  async onModuleInit(): Promise<void> {
    // Under the lock, so instances starting together don't seed the same person twice.
    await withLock(this.kv, LOCK, () => this.seedSuperAdmins());
  }

  private async seedSuperAdmins(): Promise<void> {
    for (const email of this.config.superAdminEmails) {
      if (await this.repo.findByEmail(email)) continue;
      const user = this.newUser({ email, name: email, googleSub: null, status: 'approved' });
      await this.repo.insertUser(user);
      await this.repo.insertGrant(this.newGrant(user.id, 'super_admin', null, null));
      await this.audit.record({ action: 'user.seeded', resourceType: 'user', resourceId: user.id });
    }
  }

  async withGrants(userId: string): Promise<{ user: User; grants: Grant[] } | null> {
    const user = await this.repo.findUser(userId);
    return user ? { user, grants: activeGrants(await this.repo.listGrants(userId)) } : null;
  }

  /**
   * Finds or creates the account for a verified Google identity. Accounts are matched by Google's
   * stable subject id; email is used only once, to bind a Super Admin seeded from CONFIG.
   */
  async signIn(identity: VerifiedIdentity): Promise<User> {
    const bySub = await this.repo.findByGoogleSub(identity.sub);
    if (bySub) return bySub;
    return withLock(this.kv, LOCK, async () => {
      const seeded = await this.repo.findByEmail(identity.email);
      // A password account's email was never proven, so Google must not take it over (or be taken over by it).
      if (seeded?.passwordHash)
        throw new AppError('SIGN_IN_FAILED', 'This email signs in with a password, not Google.');
      if (seeded && seeded.googleSub === null) {
        const bound = {
          ...seeded,
          googleSub: identity.sub,
          name: identity.name,
          ...this.bump(seeded, null),
        };
        await this.repo.updateUser(bound);
        return bound;
      }
      if (seeded)
        throw new AppError('SIGN_IN_FAILED', 'This email belongs to a different Google account.');
      const user = this.newUser({
        email: identity.email,
        name: identity.name,
        googleSub: identity.sub,
        status: 'pending',
      });
      await this.repo.insertUser(user);
      await this.audit.record({
        action: 'user.registered',
        resourceType: 'user',
        resourceId: user.id,
        actorUserId: user.id,
      });
      return user;
    });
  }

  byEmail(email: string): Promise<User | null> {
    return this.repo.findByEmail(email.toLowerCase());
  }

  /**
   * Creates a pending password account. Returns null, changing nothing, when the email is taken,
   * so the caller can answer the same either way and nobody learns which emails have accounts.
   */
  async registerWithPassword(p: {
    name: string;
    email: string;
    passwordHash: string;
  }): Promise<User | null> {
    return withLock(this.kv, LOCK, async () => {
      if (await this.repo.findByEmail(p.email.toLowerCase())) return null;
      const user = this.newUser({ ...p, googleSub: null, status: 'pending' });
      await this.repo.insertUser(user);
      await this.audit.record({
        action: 'user.registered',
        resourceType: 'user',
        resourceId: user.id,
        actorUserId: user.id,
        details: { method: 'password' },
      });
      return user;
    });
  }

  async list(): Promise<UserDto[]> {
    const [users, grants] = await Promise.all([this.repo.listUsers(), this.repo.listGrants()]);
    const order: Record<UserStatus, number> = { pending: 0, approved: 1, suspended: 2 };
    return users
      .sort((a, b) => order[a.status] - order[b.status] || a.email.localeCompare(b.email))
      .map((u) =>
        toUserDto(
          u,
          grants.filter((g) => g.userId === u.id),
        ),
      );
  }

  async get(userId: string): Promise<UserDto> {
    const found = await this.withGrants(userId);
    if (!found) throw new AppError('NOT_FOUND', 'Account not found.');
    return toUserDto(found.user, found.grants);
  }

  async setStatus(
    ctx: RequestContext,
    userId: string,
    status: UserStatus,
    version: number,
    requestId: string | null,
  ): Promise<UserDto> {
    return withLock(this.kv, LOCK, async () => {
      const target = await this.manageable(ctx, userId);
      if (target.user.version !== version) {
        throw new AppError(
          'VERSION_CONFLICT',
          'Someone else changed this account. Reload and try again.',
        );
      }
      assertStatusMove(target.user.status, status);
      if (status === 'suspended' && hasRole(target.grants, 'super_admin'))
        await this.assertNotLastSuperAdmin();
      const updated = { ...target.user, status, ...this.bump(target.user, ctx.user.id) };
      await this.repo.updateUser(updated);
      if (status === 'suspended') await this.sessions.revokeAllForUser(userId);
      await this.audit.record({
        action: `user.${status}`,
        resourceType: 'user',
        resourceId: userId,
        actorUserId: ctx.user.id,
        details: { from: target.user.status, to: status },
        requestId,
      });
      return toUserDto(updated, target.grants);
    });
  }

  async grant(
    ctx: RequestContext,
    userId: string,
    body: GrantRoleBody,
    requestId: string | null,
  ): Promise<UserDto> {
    assertGrantScope(body.role, body.projectId);
    if (body.role === 'super_admin') this.assertCan(ctx, 'user.manageSuper');
    return withLock(this.kv, LOCK, async () => {
      const target = await this.manageable(ctx, userId);
      if (target.user.status === 'suspended')
        throw new AppError('VALIDATION_FAILED', 'Reactivate this account before giving it a role.');
      const existing = target.grants.find(
        (g) => g.role === body.role && g.projectId === body.projectId,
      );
      if (existing) return toUserDto(target.user, target.grants);
      if (body.projectId) await this.projects.assertAssignable(body.projectId);
      const grant = this.newGrant(userId, body.role, body.projectId, ctx.user.id);
      await this.repo.insertGrant(grant);
      await this.sessions.revokeAllForUser(userId);
      await this.audit.record({
        action: 'role.granted',
        resourceType: 'user',
        resourceId: userId,
        projectId: body.projectId,
        actorUserId: ctx.user.id,
        details: { role: body.role },
        requestId,
      });
      return toUserDto(target.user, [...target.grants, grant]);
    });
  }

  async revoke(
    ctx: RequestContext,
    userId: string,
    grantId: string,
    requestId: string | null,
  ): Promise<UserDto> {
    return withLock(this.kv, LOCK, async () => {
      const target = await this.manageable(ctx, userId);
      const grant = target.grants.find((g) => g.id === grantId);
      if (!grant) throw new AppError('NOT_FOUND', 'That role was not found on this account.');
      if (grant.role === 'super_admin') {
        this.assertCan(ctx, 'user.manageSuper');
        await this.assertNotLastSuperAdmin();
      }
      await this.repo.revokeGrant(grantId, new Date().toISOString());
      await this.sessions.revokeAllForUser(userId);
      await this.audit.record({
        action: 'role.revoked',
        resourceType: 'user',
        resourceId: userId,
        projectId: grant.projectId,
        actorUserId: ctx.user.id,
        details: { role: grant.role },
        requestId,
      });
      return toUserDto(
        target.user,
        target.grants.filter((g) => g.id !== grantId),
      );
    });
  }

  /** Org Admins manage everyone except Super Admins; nobody manages their own account here. */
  async manageable(ctx: RequestContext, userId: string): Promise<{ user: User; grants: Grant[] }> {
    if (userId === ctx.user.id)
      throw new AppError(
        'OWN_ACCOUNT',
        'You cannot change your own account or roles. Ask another admin.',
      );
    const target = await this.withGrants(userId);
    if (!target) throw new AppError('NOT_FOUND', 'Account not found.');
    if (hasRole(target.grants, 'super_admin')) this.assertCan(ctx, 'user.manageSuper');
    return target;
  }

  private assertCan(ctx: RequestContext, action: 'user.manageSuper'): void {
    if (!can(ctx.actor, action))
      throw new AppError('NOT_ALLOWED', 'Only a Super Admin can do this.');
  }

  private async assertNotLastSuperAdmin(): Promise<void> {
    const [users, grants] = await Promise.all([this.repo.listUsers(), this.repo.listGrants()]);
    if (countSuperAdmins(users, grants) <= 1) {
      throw new AppError(
        'LAST_SUPER_ADMIN',
        'This is the last Super Admin. Make someone else a Super Admin first.',
      );
    }
  }

  private newUser(
    p: Pick<User, 'email' | 'name' | 'googleSub' | 'status'> & Partial<Pick<User, 'passwordHash'>>,
  ): User {
    const now = new Date().toISOString();
    return {
      passwordHash: null,
      ...p,
      id: ulid(),
      email: p.email.toLowerCase(),
      createdAt: now,
      updatedAt: now,
      updatedBy: null,
      version: 1,
    };
  }

  private newGrant(
    userId: string,
    role: Grant['role'],
    projectId: string | null,
    grantedBy: string | null,
  ): Grant {
    return {
      id: ulid(),
      userId,
      role,
      projectId,
      grantedBy,
      grantedAt: new Date().toISOString(),
      revokedAt: null,
    };
  }

  private bump(user: User, by: string | null): Pick<User, 'version' | 'updatedAt' | 'updatedBy'> {
    return { version: user.version + 1, updatedAt: new Date().toISOString(), updatedBy: by };
  }
}
