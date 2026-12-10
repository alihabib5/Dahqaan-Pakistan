import { PGlite, type Transaction } from '@electric-sql/pglite';
import type { Db, QueryResult } from '../src/infra/db';

/** Postgres compiled to WebAssembly, in-process: tests and the local preview run the real SQL. */
export class PgliteDb implements Db {
  constructor(private readonly pg: PGlite | Transaction) {}

  static create(): PgliteDb {
    return new PgliteDb(new PGlite());
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    // Multi-statement SQL (migrations) has no parameters and must go through exec().
    if (params.length === 0 && sql.includes(';')) {
      const results = await this.pg.exec(sql);
      const last = results.at(-1);
      return { rows: (last?.rows ?? []) as T[], rowCount: last?.affectedRows ?? 0 };
    }
    const r = await this.pg.query<T>(sql, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  }

  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    if (!('transaction' in this.pg)) return fn(this);
    return this.pg.transaction((tx) => fn(new PgliteDb(tx)));
  }

  async close(): Promise<void> {
    if ('close' in this.pg) await this.pg.close();
  }
}
