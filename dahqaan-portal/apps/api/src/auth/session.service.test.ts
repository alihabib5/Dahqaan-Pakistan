import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryKvStore } from '../infra/kv';
import { SessionService } from './session.service';

const input = { userId: 'u1', userAgent: 'test', ipHash: 'ip' };

describe('sessions', () => {
  afterEach(() => vi.useRealTimers());

  it('refreshes the idle timer only after a few minutes of use', async () => {
    vi.useFakeTimers();
    const sessions = new SessionService(new MemoryKvStore());
    const { token, session } = await sessions.create(input);
    expect((await sessions.fromToken(token))?.lastSeenAt).toBe(session.lastSeenAt);
    vi.advanceTimersByTime(6 * 60 * 1000);
    expect((await sessions.fromToken(token))?.lastSeenAt).not.toBe(session.lastSeenAt);
  });

  it('ends a session at the absolute limit and drops it from the list', async () => {
    vi.useFakeTimers();
    const sessions = new SessionService(new MemoryKvStore());
    const { token, session } = await sessions.create(input);
    // Pretend it was saved long ago: expiry has passed but the stored record is still there.
    await sessions.save({ ...session, expiresAt: new Date(Date.now() + 1000).toISOString() });
    vi.advanceTimersByTime(2000);
    expect(await sessions.fromToken(token)).toBeNull();
    expect(await sessions.listForUser('u1')).toEqual([]);
  });
});
