import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

const base = {
  APP_ORIGIN: 'https://portal.test/some/path',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  HASH_SECRET: 'h'.repeat(32),
  DATABASE_URL: 'postgresql://u:p@db.example.org:6543/postgres',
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

  it('requires a Postgres connection string', () => {
    expect(() => loadEnv({ ...base, DATABASE_URL: 'mysql://x' })).toThrow(/DATABASE_URL/);
  });

  it('reads the database certificate as text or from a file', () => {
    const pem = '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----\n';
    expect(loadEnv({ ...base, DATABASE_CA_CERT: pem }).DATABASE_CA_CERT).toBe(pem);
    const file = join(tmpdir(), `ca-${process.pid}.crt`);
    writeFileSync(file, pem);
    expect(loadEnv({ ...base, DATABASE_CA_CERT: file }).DATABASE_CA_CERT).toBe(pem);
    expect(() => loadEnv({ ...base, DATABASE_CA_CERT: './missing.crt' })).toThrow(
      /DATABASE_CA_CERT/,
    );
  });
});
