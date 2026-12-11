import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { allow } from './rate-limit';
import { safeReturnTo, sign, verify } from './tokens';

const S = 'x'.repeat(32);
const E = z.object({ email: z.string() });

describe('signed tokens', () => {
  it('round-trips and expires', () => {
    const t = sign({ email: 'a@x.org' }, S, 60, 0);
    expect(verify(t, S, E, 1000)?.email).toBe('a@x.org');
    expect(verify(t, S, E, 61_000)).toBeNull();
    expect(verify(sign({ other: 1 }, S, 60), S, E)).toBeNull();
  });
  it('rejects tampering, another secret and junk', () => {
    const t = sign({ email: 'a@x.org' }, S, 60);
    const [body, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ email: 'boss@x.org', exp: 9e9 })).toString(
      'base64url',
    );
    expect(verify(`${forged}.${sig ?? ''}`, S, E)).toBeNull();
    expect(verify(t, 'y'.repeat(32), E)).toBeNull();
    expect(verify(`${body ?? ''}.short`, S, E)).toBeNull();
    expect(verify(undefined, S, E)).toBeNull();
    expect(verify('a.b', S, E)).toBeNull();
  });
});

it('only returns to same-site paths', () => {
  expect(safeReturnTo('/donations')).toBe('/donations');
  expect(safeReturnTo('//evil.com')).toBe('/');
  expect(safeReturnTo('/\\evil.com')).toBe('/');
  expect(safeReturnTo('https://evil.com')).toBe('/');
  expect(safeReturnTo(null)).toBe('/');
});

it('rate limits within a window', () => {
  expect([1, 2, 3].map(() => allow('k', 2, 1000, 0))).toEqual([true, true, false]);
  expect(allow('k', 2, 1000, 2000)).toBe(true);
});
