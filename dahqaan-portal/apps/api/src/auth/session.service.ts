import { Inject, Injectable } from '@nestjs/common';
import { KV } from '../tokens';
import type { KvStore } from '../infra/kv';
import { randomToken, sha256 } from '../common/crypto';

export const SESSION_COOKIE = '__Host-dq_sid';
export const IDLE_SECONDS = 12 * 60 * 60;
export const ABSOLUTE_SECONDS = 7 * 24 * 60 * 60;
const TOUCH_EVERY_MS = 5 * 60 * 1000;

export interface Session {
  /** sha256 of the cookie token: safe to show and to store; useless as a cookie. */
  id: string;
  userId: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  csrfToken: string;
  userAgent: string;
  ipHash: string;
}

const key = (id: string) => `sess:${id}`;
const userKey = (userId: string) => `user-sess:${userId}`;

/** Server-side sessions in the shared store, so they can be listed and revoked. */
@Injectable()
export class SessionService {
  constructor(@Inject(KV) private readonly kv: KvStore) {}

  async create(
    input: Pick<Session, 'userId' | 'userAgent' | 'ipHash'>,
  ): Promise<{ token: string; session: Session }> {
    const token = randomToken();
    const now = new Date();
    const session: Session = {
      ...input,
      id: sha256(token),
      createdAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + ABSOLUTE_SECONDS * 1000).toISOString(),
      csrfToken: randomToken(),
      userAgent: input.userAgent.slice(0, 200),
    };
    await this.save(session);
    await this.kv.sAdd(userKey(session.userId), session.id);
    return { token, session };
  }

  /** The live session for a cookie token, refreshing its idle timer now and then. */
  async fromToken(token: string): Promise<Session | null> {
    const session = await this.byId(sha256(token));
    if (!session) return null;
    if (Date.now() - Date.parse(session.lastSeenAt) > TOUCH_EVERY_MS) {
      session.lastSeenAt = new Date().toISOString();
      await this.save(session);
    }
    return session;
  }

  async byId(id: string): Promise<Session | null> {
    const raw = await this.kv.get(key(id));
    if (!raw) return null;
    const session = JSON.parse(raw) as Session;
    if (Date.parse(session.expiresAt) <= Date.now()) {
      await this.revoke(session);
      return null;
    }
    return session;
  }

  async save(session: Session): Promise<void> {
    const left = Math.floor((Date.parse(session.expiresAt) - Date.now()) / 1000);
    await this.kv.set(key(session.id), JSON.stringify(session), {
      ttlSeconds: Math.max(1, Math.min(IDLE_SECONDS, left)),
    });
  }

  async listForUser(userId: string): Promise<Session[]> {
    const ids = await this.kv.sMembers(userKey(userId));
    const sessions: Session[] = [];
    for (const id of ids) {
      const s = await this.byId(id);
      if (s) sessions.push(s);
      else await this.kv.sRem(userKey(userId), id);
    }
    return sessions.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  }

  async revoke(session: Pick<Session, 'id' | 'userId'>): Promise<void> {
    await this.kv.del(key(session.id));
    await this.kv.sRem(userKey(session.userId), session.id);
  }

  /** Signs a user out everywhere, optionally keeping one session. Returns how many ended. */
  async revokeAllForUser(userId: string, keepId?: string): Promise<number> {
    let count = 0;
    for (const id of await this.kv.sMembers(userKey(userId))) {
      if (id === keepId) continue;
      await this.revoke({ id, userId });
      count++;
    }
    return count;
  }
}
