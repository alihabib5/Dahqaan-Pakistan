import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PostgresKvStore, withLock } from '../src/infra/kv';
import { testDb } from './db';
import type { PgliteDb } from './pglite-db';

let db: PgliteDb;
let kv: PostgresKvStore;
beforeEach(async () => {
  db = await testDb();
  kv = new PostgresKvStore(db);
});
afterEach(() => {
  vi.useRealTimers();
});

const expireAll = () =>
  db.query("update portal_personal.kv set expires_at = now() - interval '1 second'", []);

describe('Postgres shared store', () => {
  it('expires values and restarts expired counters', async () => {
    await kv.set('a', '1', { ttlSeconds: 10 });
    await kv.set('forever', 'x');
    expect(await kv.incr('c', 10)).toBe(1);
    expect(await kv.incr('c', 10)).toBe(2);
    expect(await kv.get('a')).toBe('1');
    await expireAll();
    expect(await kv.get('a')).toBeNull();
    expect(await kv.incr('c', 10)).toBe(1);
  });

  it('set-if-absent and take are one-shot, and an expired key can be taken over', async () => {
    expect(await kv.set('k', 'x', { ttlSeconds: 10, onlyIfAbsent: true })).toBe(true);
    expect(await kv.set('k', 'y', { onlyIfAbsent: true })).toBe(false);
    expect(await kv.take('k')).toBe('x');
    expect(await kv.take('k')).toBeNull();
    await kv.set('old', 'x', { ttlSeconds: 10 });
    await expireAll();
    expect(await kv.take('old')).toBeNull();
    await kv.set('lock', 'a', { ttlSeconds: 10 });
    await expireAll();
    expect(await kv.set('lock', 'b', { ttlSeconds: 10, onlyIfAbsent: true })).toBe(true);
  });

  it('keeps sets', async () => {
    await kv.sAdd('s', 'a');
    await kv.sAdd('s', 'b');
    await kv.sAdd('s', 'b');
    await kv.sRem('s', 'a');
    expect(await kv.sMembers('s')).toEqual(['b']);
    await kv.del('s');
    expect(await kv.sMembers('s')).toEqual([]);
  });
});

describe('withLock', () => {
  it('runs critical sections one at a time and releases on error', async () => {
    const order: string[] = [];
    const task = (name: string) =>
      withLock(kv, 'x', async () => {
        order.push(`${name}:in`);
        await new Promise((r) => setTimeout(r, 20));
        order.push(`${name}:out`);
      });
    await Promise.all([task('a'), task('b')]);
    expect(order.join(' ')).toMatch(/^(a:in a:out b:in b:out|b:in b:out a:in a:out)$/);
    await expect(withLock(kv, 'x', () => Promise.reject(new Error('boom')))).rejects.toThrow(
      'boom',
    );
    expect(await kv.get('lock:x')).toBeNull();
  });

  it('gives up with a clear error when the lock never frees', async () => {
    await kv.set('lock:busy', 'other');
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const attempt = withLock(kv, 'busy', () => Promise.resolve(1));
    const settled = expect(attempt).rejects.toMatchObject({ code: 'STORE_UNAVAILABLE' });
    for (let i = 0; i < 120; i++) await vi.advanceTimersByTimeAsync(60);
    await settled;
  });
});
