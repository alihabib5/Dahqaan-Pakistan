import { randomUUID } from 'node:crypto';
import { AppError } from '../common/app-error';
import type { Db } from './db';

/**
 * The shared store every serverless instance sees: sessions, locks, rate limits, one-time values.
 * Postgres-backed (ADR 0014); the interface keeps a cache such as Redis an option for later.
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

/** Short-lived values in Postgres (portal_personal.kv), shared by every serverless instance. */
export class PostgresKvStore implements KvStore {
  constructor(private readonly db: Db) {}

  async get(key: string) {
    const r = await this.db.query<{ value: string }>(
      'select value from portal_personal.kv where key = $1 and (expires_at is null or expires_at > now())',
      [key],
    );
    return r.rows[0]?.value ?? null;
  }

  async set(
    key: string,
    value: string,
    opts: { ttlSeconds?: number; onlyIfAbsent?: boolean } = {},
  ) {
    // shortcut: expired rows are swept on about 1 in 100 writes; add a scheduled job if the table grows.
    if (Math.random() < 0.01)
      await this.db.query('delete from portal_personal.kv where expires_at < now()', []);
    const expires = opts.ttlSeconds ?? null;
    const r = await this.db.query(
      `insert into portal_personal.kv (key, value, expires_at)
       values ($1, $2, case when $3::int is null then null else now() + make_interval(secs => $3::int) end)
       on conflict (key) do update set value = excluded.value, expires_at = excluded.expires_at
       ${opts.onlyIfAbsent ? 'where portal_personal.kv.expires_at <= now()' : ''}
       returning key`,
      [key, value, expires],
    );
    return r.rows.length > 0;
  }

  async take(key: string) {
    const r = await this.db.query<{ value: string; live: boolean }>(
      'delete from portal_personal.kv where key = $1 returning value, (expires_at is null or expires_at > now()) as live',
      [key],
    );
    const row = r.rows[0];
    return row?.live ? row.value : null;
  }

  async del(key: string) {
    await this.db.query('delete from portal_personal.kv where key = $1', [key]);
    await this.db.query('delete from portal_personal.kv_sets where key = $1', [key]);
  }

  async incr(key: string, ttlSeconds: number) {
    const r = await this.db.query<{ value: string }>(
      `insert into portal_personal.kv (key, value, expires_at)
       values ($1, '1', now() + make_interval(secs => $2::int))
       on conflict (key) do update set
         value = case when portal_personal.kv.expires_at <= now() then '1'
                      else (portal_personal.kv.value::int + 1)::text end,
         expires_at = case when portal_personal.kv.expires_at <= now() then excluded.expires_at
                           else portal_personal.kv.expires_at end
       returning value`,
      [key, ttlSeconds],
    );
    return Number(r.rows[0]?.value ?? 0);
  }

  async sAdd(key: string, member: string) {
    await this.db.query(
      'insert into portal_personal.kv_sets (key, member) values ($1, $2) on conflict do nothing',
      [key, member],
    );
  }

  async sRem(key: string, member: string) {
    await this.db.query('delete from portal_personal.kv_sets where key = $1 and member = $2', [
      key,
      member,
    ]);
  }

  async sMembers(key: string) {
    const r = await this.db.query<{ member: string }>(
      'select member from portal_personal.kv_sets where key = $1',
      [key],
    );
    return r.rows.map((x) => x.member);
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
    // shortcut: check-then-delete is not atomic; a lock that expired mid-run could be freed early. Add a compare-and-delete if fn can exceed the 15 s TTL.
    if ((await kv.get(key)) === token) await kv.del(key);
  }
}
