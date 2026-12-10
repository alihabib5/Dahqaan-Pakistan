import { describe, expect, it, vi } from 'vitest';
import { PgDb } from './db';

// Nothing listens on port 1, so connections are refused at once.
const NOWHERE = 'postgresql://u:p@127.0.0.1:1/db';

/** Swaps the pool for a fake client, to check transaction handling without a server. */
function withFakeClient(db: PgDb, failOn?: string) {
  const sql: string[] = [];
  const client = {
    query: vi.fn((q: string) => {
      sql.push(q);
      return q === failOn
        ? Promise.reject(Object.assign(new Error('x'), { code: '23505' }))
        : Promise.resolve({ rows: [{ q }], rowCount: 1 });
    }),
    release: vi.fn(),
  };
  (db as unknown as { pool: { connect: () => Promise<typeof client> } }).pool = {
    connect: () => Promise.resolve(client),
  };
  return { sql, client };
}

describe('PgDb', () => {
  it('refuses a remote database without the CA certificate', () => {
    expect(() => new PgDb('postgresql://u:p@db.example.com:6543/postgres', undefined)).toThrow(
      /DATABASE_CA_CERT/,
    );
    expect(() => new PgDb('postgresql://u:p@db.example.com:6543/postgres', 'PEM')).not.toThrow();
  });

  it('turns a refused connection into STORE_UNAVAILABLE', async () => {
    const db = new PgDb(NOWHERE, undefined);
    await expect(db.query('select 1')).rejects.toMatchObject({ code: 'STORE_UNAVAILABLE' });
    await expect(db.transaction(() => Promise.resolve(1))).rejects.toMatchObject({
      code: 'STORE_UNAVAILABLE',
    });
    await db.close();
  });

  it('commits a transaction, or rolls it back and keeps the original error', async () => {
    const ok = new PgDb(NOWHERE, undefined);
    const a = withFakeClient(ok);
    expect(
      await ok.transaction(
        async (tx) => (await tx.transaction((t2) => t2.query('select 1'))).rowCount,
      ),
    ).toBe(1);
    expect(a.sql).toEqual(['begin', 'select 1', 'commit']);
    expect(a.client.release).toHaveBeenCalled();

    const bad = new PgDb(NOWHERE, undefined);
    const b = withFakeClient(bad, 'insert');
    await expect(bad.transaction((tx) => tx.query('insert'))).rejects.toMatchObject({
      code: '23505',
    });
    expect(b.sql).toEqual(['begin', 'insert', 'rollback']);
    expect(b.client.release).toHaveBeenCalled();
  });
});
