import { afterAll, describe, expect, it } from 'vitest';
import { migrate } from '../src/infra/migrations';
import { PgliteDb } from './pglite-db';

const db = PgliteDb.create();
afterAll(() => db.close());

describe('migrations', () => {
  it('apply once and are safe to run again', async () => {
    expect(await migrate(db)).toEqual(['0001_init']);
    expect(await migrate(db)).toEqual([]);
  });

  it('keep the audit log append-only', async () => {
    await db.query(
      `insert into portal.audit_log (id, at, action, resource_type, details) values ('a', now(), 'x', 'y', '{}')`,
      [],
    );
    await expect(db.query(`update portal.audit_log set action = 'z'`, [])).rejects.toThrow(
      /append-only/,
    );
    await expect(db.query(`delete from portal.audit_log`, [])).rejects.toThrow(/append-only/);
  });

  it('store emails in lower case only and project names once', async () => {
    await expect(
      db.query(
        `insert into portal_personal.users (id, email, name, status, created_at, updated_at, version) values ('u', 'A@x.org', 'A', 'pending', now(), now(), 1)`,
        [],
      ),
    ).rejects.toThrow();
    const insert = (id: string, name: string) =>
      db.query(
        `insert into portal.projects (id, name, type, modules, created_at, updated_at, version) values ($1, $2, 'other', '[]', now(), now(), 1)`,
        [id, name],
      );
    await insert('p1', 'KIRAN');
    await expect(insert('p2', 'kiran')).rejects.toThrow();
  });
});
