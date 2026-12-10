// Refreshes the read-only Google Sheets copy: `pnpm --filter @dahqaan/api sheets-copy` (builds first).
// Run nightly by .github/workflows/sheets-copy.yml.
import { existsSync, readFileSync } from 'node:fs';
import { readCaCert } from './env';
import { PgDb } from './infra/db';
import { GoogleSheetsWriter } from './infra/sheets';
import { PostgresProjectsRepository } from './projects/adapters/postgres-projects.repository';
import { copyToSheets } from './sheets-copy/sheets-copy';

/** The service account key: the JSON itself (GitHub secret) or the path of the downloaded file. */
const readKey = (v: string) =>
  JSON.parse(v.trim().startsWith('{') ? v : readFileSync(v, 'utf8')) as {
    client_email: string;
    private_key: string;
  };

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { DATABASE_URL, DATABASE_CA_CERT, GOOGLE_SERVICE_ACCOUNT_KEY, SHEETS_COPY_ID } =
    process.env;
  if (!DATABASE_URL || !GOOGLE_SERVICE_ACCOUNT_KEY || !SHEETS_COPY_ID) {
    throw new Error('Set DATABASE_URL, GOOGLE_SERVICE_ACCOUNT_KEY and SHEETS_COPY_ID first.');
  }
  const db = new PgDb(DATABASE_URL, readCaCert(DATABASE_CA_CERT));
  try {
    const projects = await new PostgresProjectsRepository(db).list();
    await copyToSheets(
      new GoogleSheetsWriter(readKey(GOOGLE_SERVICE_ACCOUNT_KEY), SHEETS_COPY_ID),
      {
        projects,
      },
    );
    console.log(`Copied ${String(projects.length)} projects to the Google Sheet.`);
  } finally {
    await db.close();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
