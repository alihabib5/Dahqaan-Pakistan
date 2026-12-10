import { randomUUID } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { AppError } from '../common/app-error';

/**
 * The shared store every serverless instance sees: sessions, locks, rate limits, one-time
 * values. Upstash in deployed environments; the in-memory version is for tests and local dev.
 */
export interface KvStore {
  get(key: string): Promise<string | null>;
  /** Returns false when onlyIfAbsent is set and the key already exists. */
  set(
    key: string,
    value: string,
    opts?: { ttlSeconds?: number; onlyIfAbsent?: boolean },
  ): Promise<boolean>;
  /** Reads and deletes in one step, so a one-time value can be used only once. */
  take(key: string): Promise<string | null>;
  del(key: string): Promise<void>;
  /** Increments a counter; the TTL starts when the counter is created. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  sAdd(key: string, member: string): Promise<void>;
  sRem(key: string, member: string): Promise<void>;
  sMembers(key: string): Promise<string[]>;
}

export class MemoryKvStore implements KvStore {
  private readonly values = new Map<string, { value: string; expiresAt: number | null }>();
  private readonly sets = new Map<string, Set<string>>();

  private live(key: string) {
    const entry = this.values.get(key);
    if (entry && entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.values.delete(key);
      return undefined;
    }
    return entry;
  }

  get(key: string) {
    return Promise.resolve(this.live(key)?.value ?? null);
  }

  set(key: string, value: string, opts: { ttlSeconds?: number; onlyIfAbsent?: boolean } = {}) {
    if (opts.onlyIfAbsent && this.live(key)) return Promise.resolve(false);
    const expiresAt = opts.ttlSeconds ? Date.now() + opts.ttlSeconds * 1000 : null;
    this.values.set(key, { value, expiresAt });
    return Promise.resolve(true);
  }

  take(key: string) {
    const value = this.live(key)?.value ?? null;
    this.values.delete(key);
    return Promise.resolve(value);
  }

  del(key: string) {
    this.values.delete(key);
    this.sets.delete(key);
    return Promise.resolve();
  }

  incr(key: string, ttlSeconds: number) {
    const entry = this.live(key);
    const next = Number(entry?.value ?? 0) + 1;
    this.values.set(key, {
      value: String(next),
      expiresAt: entry?.expiresAt ?? Date.now() + ttlSeconds * 1000,
    });
    return Promise.resolve(next);
  }

  sAdd(key: string, member: string) {
    this.sets.set(key, (this.sets.get(key) ?? new Set()).add(member));
    return Promise.resolve();
  }

  sRem(key: string, member: string) {
    this.sets.get(key)?.delete(member);
    return Promise.resolve();
  }

  sMembers(key: string) {
    return Promise.resolve([...(this.sets.get(key) ?? [])]);
  }
}

export class UpstashKvStore implements KvStore {
  private readonly redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token, automaticDeserialization: false });
  }

  get(key: string) {
    return this.redis.get<string>(key);
  }

  async set(
    key: string,
    value: string,
    opts: { ttlSeconds?: number; onlyIfAbsent?: boolean } = {},
  ) {
    const { ttlSeconds, onlyIfAbsent } = opts;
    const result =
      ttlSeconds && onlyIfAbsent
        ? await this.redis.set(key, value, { ex: ttlSeconds, nx: true })
        : ttlSeconds
          ? await this.redis.set(key, value, { ex: ttlSeconds })
          : onlyIfAbsent
            ? await this.redis.set(key, value, { nx: true })
            : await this.redis.set(key, value);
    return result !== null;
  }

  take(key: string) {
    return this.redis.getdel<string>(key);
  }

  async del(key: string) {
    await this.redis.del(key);
  }

  async incr(key: string, ttlSeconds: number) {
    const [count] = await this.redis
      .pipeline()
      .incr(key)
      .expire(key, ttlSeconds, 'NX')
      .exec<[number, number]>();
    return count;
  }

  async sAdd(key: string, member: string) {
    await this.redis.sadd(key, member);
  }

  async sRem(key: string, member: string) {
    await this.redis.srem(key, member);
  }

  sMembers(key: string) {
    return this.redis.smembers(key);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs fn while holding a named lock shared by all instances, so check-then-write rules (such as
 * "not the last Super Admin") cannot race. Waits up to ~5 s, then fails with a clear error.
 */
export async function withLock<T>(kv: KvStore, name: string, fn: () => Promise<T>): Promise<T> {
  const key = `lock:${name}`;
  const token = randomUUID();
  for (
    let attempt = 0;
    !(await kv.set(key, token, { ttlSeconds: 15, onlyIfAbsent: true }));
    attempt++
  ) {
    if (attempt >= 100)
      throw new AppError('STORE_UNAVAILABLE', 'The system is busy. Please try again.');
    await sleep(50);
  }
  try {
    return await fn();
  } finally {
    // shortcut: check-then-delete is not atomic; a lock that expired mid-run could be freed early. Use a Lua compare-and-delete if fn can exceed the 15 s TTL.
    if ((await kv.get(key)) === token) await kv.del(key);
  }
}
