import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

const base = {
  APP_ORIGIN: 'https://portal.test/some/path',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  HASH_SECRET: 'h'.repeat(32),
};

describe('loadEnv', () => {
  it('applies defaults and keeps only the origin', () => {
    const env = loadEnv(base);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      APP_ORIGIN: 'https://portal.test',
    });
  });

  it('lists every problem', () => {
    expect(() => loadEnv({ ...base, GOOGLE_CLIENT_ID: '', HASH_SECRET: 'short' })).toThrow(
      /GOOGLE_CLIENT_ID[\s\S]*HASH_SECRET: Use at least 32/,
    );
  });

  it('requires the shared store in production', () => {
    expect(() => loadEnv({ ...base, NODE_ENV: 'production' })).toThrow(/UPSTASH/);
  });
});
