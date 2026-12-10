import { migrate } from '../src/infra/migrations';
import { PgliteDb } from './pglite-db';

let shared: PgliteDb | undefined;

/** One migrated in-process Postgres per test file, emptied before each use. */
export async function testDb(keepData = false): Promise<PgliteDb> {
  if (!shared) {
    shared = PgliteDb.create();
    await migrate(shared);
  }
  if (keepData) return shared;
  await shared.query(
    'truncate portal.settings, portal.projects, portal.role_grants, portal.audit_log, portal_personal.users, portal_personal.kv, portal_personal.kv_sets cascade;',
  );
  return shared;
}
