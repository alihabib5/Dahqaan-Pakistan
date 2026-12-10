// Applies database migrations to DATABASE_URL: `pnpm --filter @dahqaan/api migrate (builds first)`.
import { existsSync } from 'node:fs';
import { readCaCert } from './env';
import { PgDb } from './infra/db';
import { migrate } from './infra/migrations';

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Set DATABASE_URL first.');
  const db = new PgDb(url, readCaCert(process.env.DATABASE_CA_CERT));
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Already up to date.');
  } finally {
    await db.close();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
