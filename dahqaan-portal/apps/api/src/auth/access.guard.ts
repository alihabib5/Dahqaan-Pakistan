import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { can } from '@dahqaan/shared';
import { AppError } from '../common/app-error';
import type { AppRequest } from '../common/request-context';
import type { Env } from '../env';
import { ENV } from '../tokens';
import { UsersService } from '../users/users.service';
import { ACCESS_KEY, type AccessRule } from './access.decorators';
import { SESSION_COOKIE, SessionService } from './session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * The one gate for every route, deny by default: a route with no access rule is refused.
 * Order: CSRF origin check, session, account status, policy.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rule) throw new AppError('NOT_ALLOWED', 'You do not have access to this.');
    const req = context.switchToHttp().getRequest<AppRequest>();
    const unsafe = !SAFE_METHODS.has(req.method);

    if (unsafe && req.get('origin') !== this.env.APP_ORIGIN) {
      throw new AppError(
        'CSRF_FAILED',
        'This request came from somewhere we do not trust. Reload the page and try again.',
      );
    }
    if (rule.kind === 'public') return true;

    const cookies = req.cookies as Record<string, unknown> | undefined;
    const token = cookies?.[SESSION_COOKIE];
    const session = typeof token === 'string' ? await this.sessions.fromToken(token) : null;
    if (!session) throw new AppError('NOT_SIGNED_IN', 'Please sign in.');
    if (unsafe && req.get('x-csrf-token') !== session.csrfToken) {
      throw new AppError('CSRF_FAILED', 'Your page is out of date. Reload it and try again.');
    }
    const found = await this.users.withGrants(session.userId);
    if (!found || found.user.status === 'suspended') {
      await this.sessions.revoke(session);
      throw new AppError('NOT_SIGNED_IN', 'Please sign in.');
    }
    const { user, grants } = found;
    req.ctx = { session, user, grants, actor: { status: user.status, grants } };
    if (rule.kind === 'signedIn') return true;

    if (user.status !== 'approved')
      throw new AppError('NOT_APPROVED', 'Your account is waiting for approval.');
    const projectId = rule.projectParam ? req.params[rule.projectParam] : undefined;
    if (!can(req.ctx.actor, rule.action, typeof projectId === 'string' ? projectId : undefined)) {
      throw new AppError('NOT_ALLOWED', 'You do not have access to this.');
    }
    return true;
  }
}
