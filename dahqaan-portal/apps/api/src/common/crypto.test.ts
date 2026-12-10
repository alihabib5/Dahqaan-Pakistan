import { describe, expect, it } from 'vitest';
import { hmac } from './crypto';

describe('crypto', () => {
  it('hashes IPs with a key so they cannot be looked up', () => {
    expect(hmac('k1', '10.0.0.1')).not.toBe(hmac('k2', '10.0.0.1'));
    expect(hmac('k1', '10.0.0.1')).toHaveLength(22);
  });
});
