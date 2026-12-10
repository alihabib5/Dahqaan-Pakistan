import { Pool, type PoolClient } from 'pg';
import { AppError } from '../common/app-error';

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

/** The one way code reaches Postgres. Adapters write SQL against this; tests use PGlite behind it. */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  /** Runs fn in one transaction; any throw rolls everything back. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Postgres error codes the adapters turn into readable errors. */
export const PG = { uniqueViolation: '23505', foreignKeyViolation: '23503' } as const;

export const pgCode = (e: unknown): string | undefined =>
  typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'string'
    ? e.code
    : undefined;

/** Connection failures become STORE_UNAVAILABLE, so people see a clear message, not a stack. */
function wrap(e: unknown): never {
  const code = pgCode(e);
  if (code && /^(08|57P|53)/.test(code)) {
    throw new AppError('STORE_UNAVAILABLE', 'The database is not responding. Please try again.');
  }
  if (e instanceof Error && /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|timeout/i.test(e.message)) {
    throw new AppError('STORE_UNAVAILABLE', 'The database is not responding. Please try again.');
  }
  throw e;
}

class ClientDb implements Db {
  constructor(private readonly client: PoolClient) {}

  async query<T>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const r = await this.client.query(sql, params).catch(wrap);
    return { rows: r.rows as T[], rowCount: r.rowCount ?? 0 };
  }

  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    return fn(this); // already inside one
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}

export class PgDb implements Db {
  private readonly pool: Pool;

  /**
   * TLS is always verified against the given CA (Supabase's root certificate). Only a local
   * database on this machine may skip TLS.
   */
  constructor(connectionString: string, caCert: string | undefined) {
    const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(connectionString);
    if (!local && !caCert) {
      throw new Error(
        'DATABASE_CA_CERT is missing. Download the certificate from Supabase (Database > Settings > SSL Configuration) and set it.',
      );
    }
    // Parts, not connectionString: pg lets a connection string replace the ssl settings below.
    const url = new URL(connectionString);
    this.pool = new Pool({
      host: url.hostname,
      port: Number(url.port || 5432),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1) || 'postgres',
      // Serverless instances each hold a few connections; the Supabase pooler shares them out.
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ...(local ? {} : { ssl: { ca: caCert, rejectUnauthorized: true } }),
    });
  }

  async query<T>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const r = await this.pool.query(sql, params).catch(wrap);
    return { rows: r.rows as T[], rowCount: r.rowCount ?? 0 };
  }

  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    const client = await this.pool.connect().catch(wrap);
    try {
      await client.query('begin');
      const result = await fn(new ClientDb(client));
      await client.query('commit');
      return result;
    } catch (e) {
      await client.query('rollback').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}

/** Timestamps come back as Date from pg and PGlite alike; the API speaks ISO strings. */
export const iso = (v: unknown): string =>
  (v instanceof Date ? v : new Date(String(v))).toISOString();

export const isoOrNull = (v: unknown): string | null =>
  v === null || v === undefined ? null : iso(v);
