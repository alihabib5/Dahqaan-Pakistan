import { Inject, Injectable } from '@nestjs/common';
import type { MeDto, PasswordSignInBody, PasswordSignUpBody } from '@dahqaan/shared';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { hmac, randomToken, sha256 } from '../common/crypto';
import type { RequestContext } from '../common/request-context';
import type { Env } from '../env';
import type { KvStore } from '../infra/kv';
import { ENV, IDENTITY_PROVIDER, KV } from '../tokens';
import { toUserDto, UsersService } from '../users/users.service';
import type { User } from '../users/domain/user';
import type { IdentityProvider } from './identity-provider';
import { DUMMY_HASH, hashPassword, verifyPassword } from './password';
import { rateLimit } from './rate-limit';
import { SessionService } from './session.service';

const LOGIN_TTL_SECONDS = 10 * 60;

interface PendingLogin {
  nonce: string;
  codeVerifier: string;
  returnTo: string;
}

export interface Client {
  ip: string;
  userAgent: string;
  requestId: string | null;
}

/** Only same-site paths, so sign-in can never bounce someone to another site. */
export const safeReturnTo = (value: unknown): string =>
  typeof value === 'string' && /^\/(?![/\\])[^\s]*$/.test(value) ? value : '/';

@Injectable()
export class AuthService {
  constructor(
    @Inject(IDENTITY_PROVIDER) private readonly idp: IdentityProvider,
    @Inject(KV) private readonly kv: KvStore,
    @Inject(ENV) private readonly env: Env,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  ipHash(ip: string): string {
    return hmac(this.env.HASH_SECRET, ip);
  }

  /** Starts Google sign-in with state, nonce and PKCE. The caller binds state to the browser by cookie. */
  async start(returnTo: unknown, client: Client): Promise<{ url: string; state: string }> {
    await rateLimit(this.kv, `signin:${this.ipHash(client.ip)}`, 10, 60);
    const state = randomToken();
    const login: PendingLogin = {
      nonce: randomToken(),
      codeVerifier: randomToken(48),
      returnTo: safeReturnTo(returnTo),
    };
    await this.kv.set(`oidc:${state}`, JSON.stringify(login), { ttlSeconds: LOGIN_TTL_SECONDS });
    return {
      url: this.idp.authUrl({
        state,
        nonce: login.nonce,
        codeChallenge: sha256(login.codeVerifier),
      }),
      state,
    };
  }

  /** Finishes sign-in. Returns the new session token and where the browser should go next. */
  async finish(
    query: { code?: unknown; state?: unknown },
    cookieState: unknown,
    client: Client,
  ): Promise<{ token: string; next: string }> {
    // Not rate-limited: a callback needs the one-time state that a (limited) start created.
    const ipHash = this.ipHash(client.ip);
    try {
      const { code, state } = query;
      if (typeof code !== 'string' || typeof state !== 'string' || state !== cookieState) {
        throw new AppError('SIGN_IN_FAILED', 'Sign-in expired or was started in another browser.');
      }
      const raw = await this.kv.take(`oidc:${state}`);
      if (!raw) throw new AppError('SIGN_IN_FAILED', 'Sign-in expired. Please try again.');
      const login = JSON.parse(raw) as PendingLogin;
      const identity = await this.idp.exchange(code, login.codeVerifier);
      if (identity.nonce !== login.nonce)
        throw new AppError('SIGN_IN_FAILED', 'Sign-in could not be verified.');
      if (!identity.emailVerified)
        throw new AppError('SIGN_IN_FAILED', 'Your Google email address is not verified.');

      const user = await this.users.signIn(identity);
      if (user.status === 'suspended')
        throw new AppError('SIGN_IN_FAILED', 'This account is suspended.');
      return await this.openSession(user, login.returnTo, client, 'google');
    } catch (e) {
      await this.audit.record({
        action: 'auth.sign_in_failed',
        resourceType: 'user',
        details: { code: e instanceof AppError ? e.code : 'INTERNAL' },
        requestId: client.requestId,
        ipHash,
      });
      if (e instanceof AppError) throw e;
      throw new AppError('SIGN_IN_FAILED', 'Sign-in with Google failed. Please try again.');
    }
  }

  /** Always answers the same, so the form never reveals whether an email already has an account. */
  async signUpWithPassword(body: PasswordSignUpBody, client: Client): Promise<void> {
    await rateLimit(this.kv, `signup:${this.ipHash(client.ip)}`, 5, 60 * 60);
    const passwordHash = await hashPassword(body.password);
    await this.users.registerWithPassword({ name: body.name, email: body.email, passwordHash });
  }

  async signInWithPassword(
    body: PasswordSignInBody,
    client: Client,
  ): Promise<{ token: string; next: string }> {
    const ipHash = this.ipHash(client.ip);
    await rateLimit(this.kv, `pw-ip:${ipHash}`, 10, 60);
    // Per account too, so guessing one person's password from many addresses is slow.
    await rateLimit(
      this.kv,
      `pw-user:${hmac(this.env.HASH_SECRET, body.email.toLowerCase())}`,
      5,
      60,
    );
    const user = await this.users.byEmail(body.email);
    const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || user.status === 'suspended') {
      await this.audit.record({
        action: 'auth.sign_in_failed',
        resourceType: 'user',
        details: { code: 'SIGN_IN_FAILED', method: 'password' },
        requestId: client.requestId,
        ipHash,
      });
      // One message for every failure, so it never confirms which emails exist.
      throw new AppError('SIGN_IN_FAILED', 'That email and password did not match an account.');
    }
    return this.openSession(user, safeReturnTo(body.returnTo), client, 'password');
  }

  private async openSession(
    user: User,
    returnTo: string,
    client: Client,
    method: 'google' | 'password',
  ): Promise<{ token: string; next: string }> {
    const ipHash = this.ipHash(client.ip);
    const { token } = await this.sessions.create({
      userId: user.id,
      userAgent: client.userAgent,
      ipHash,
    });
    await this.audit.record({
      action: 'auth.signed_in',
      resourceType: 'user',
      resourceId: user.id,
      actorUserId: user.id,
      details: { method },
      requestId: client.requestId,
      ipHash,
    });
    return { token, next: user.status === 'approved' ? returnTo : '/pending' };
  }

  async signOut(ctx: RequestContext, client: Client): Promise<void> {
    await this.sessions.revoke(ctx.session);
    await this.audit.record({
      action: 'auth.signed_out',
      resourceType: 'user',
      resourceId: ctx.user.id,
      actorUserId: ctx.user.id,
      requestId: client.requestId,
    });
  }

  me(ctx: RequestContext): MeDto {
    return {
      user: toUserDto(ctx.user, ctx.grants),
      csrfToken: ctx.session.csrfToken,
    };
  }
}
