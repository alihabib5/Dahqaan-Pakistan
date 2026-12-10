import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryKvStore, withLock } from './kv';

afterEach(() => {
  vi.useRealTimers();
});

describe('MemoryKvStore', () => {
  it('expires values and counters', async () => {
    vi.useFakeTimers();
    const kv = new MemoryKvStore();
    await kv.set('a', '1', { ttlSeconds: 10 });
    expect(await kv.incr('c', 10)).toBe(1);
    expect(await kv.incr('c', 10)).toBe(2);
    vi.advanceTimersByTime(10_001);
    expect(await kv.get('a')).toBeNull();
    expect(await kv.incr('c', 10)).toBe(1);
  });

  it('set-if-absent and take are one-shot', async () => {
    const kv = new MemoryKvStore();
    expect(await kv.set('k', 'x', { onlyIfAbsent: true })).toBe(true);
    expect(await kv.set('k', 'y', { onlyIfAbsent: true })).toBe(false);
    expect(await kv.take('k')).toBe('x');
    expect(await kv.take('k')).toBeNull();
  });

  it('keeps sets', async () => {
    const kv = new MemoryKvStore();
    await kv.sAdd('s', 'a');
    await kv.sAdd('s', 'b');
    await kv.sRem('s', 'a');
    expect(await kv.sMembers('s')).toEqual(['b']);
    await kv.del('s');
    expect(await kv.sMembers('s')).toEqual([]);
  });
});

describe('withLock', () => {
  it('runs critical sections one at a time and releases on error', async () => {
    const kv = new MemoryKvStore();
    const order: string[] = [];
    const task = (name: string) =>
      withLock(kv, 'x', async () => {
        order.push(`${name}:in`);
        await new Promise((r) => setTimeout(r, 20));
        order.push(`${name}:out`);
      });
    await Promise.all([task('a'), task('b')]);
    expect(order).toEqual(['a:in', 'a:out', 'b:in', 'b:out']);
    await expect(withLock(kv, 'x', () => Promise.reject(new Error('boom')))).rejects.toThrow(
      'boom',
    );
    expect(await kv.get('lock:x')).toBeNull();
  });

  it('gives up with a clear error when the lock never frees', async () => {
    const kv = new MemoryKvStore();
    await kv.set('lock:busy', 'other');
    vi.useFakeTimers();
    const attempt = withLock(kv, 'busy', () => Promise.resolve(1));
    const settled = expect(attempt).rejects.toMatchObject({ code: 'STORE_UNAVAILABLE' });
    await vi.runAllTimersAsync();
    await settled;
  });
});
