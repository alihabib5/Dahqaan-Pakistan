import { UpdateSettingsBodySchema } from '@dahqaan/shared';
import { AppError } from '../../common/app-error';
import { type Db, iso } from '../../infra/db';
import {
  INSERT_PROJECT,
  projectParams,
} from '../../projects/adapters/postgres-projects.repository';
import type { Project } from '../../projects/project';
import type { Settings, SettingsRepository } from '../settings.repository';

type Data = Omit<Settings, 'version' | 'updatedAt' | 'updatedBy'>;

interface Row {
  data: Data;
  updated_at: Date;
  updated_by: string | null;
  version: number;
}

// The stored JSON holds only the editable settings; version and timestamps have their own columns.
const DataSchema = UpdateSettingsBodySchema.omit({ version: true });
const dataOf = (s: Settings): Data => DataSchema.parse(s);

/** One row (id = 1) holding the organisation's settings as JSON. */
export class PostgresSettingsRepository implements SettingsRepository {
  constructor(private readonly db: Db) {}

  async get() {
    const r = await this.db.query<Row>(
      'select data, updated_at, updated_by, version from portal.settings where id = 1',
      [],
    );
    const row = r.rows[0];
    return row
      ? {
          ...row.data,
          updatedAt: iso(row.updated_at),
          updatedBy: row.updated_by,
          version: row.version,
        }
      : null;
  }

  async update(s: Settings) {
    const r = await this.db.query(
      `update portal.settings set data = $1::jsonb, updated_at = $2, updated_by = $3, version = $4
       where id = 1 and version = $4 - 1 returning id`,
      [JSON.stringify(dataOf(s)), s.updatedAt, s.updatedBy, s.version],
    );
    if (r.rows.length === 0) {
      throw new AppError(
        'VERSION_CONFLICT',
        'Someone else changed the settings. Reload and try again.',
      );
    }
  }

  seed(s: Settings, projects: readonly Project[]) {
    return this.db.transaction(async (tx) => {
      // The settings row is the "already seeded" marker: a second instance waits here, then skips.
      const r = await tx.query(
        `insert into portal.settings (id, data, updated_at, updated_by, version)
         values (1, $1::jsonb, $2, $3, $4) on conflict (id) do nothing returning id`,
        [JSON.stringify(dataOf(s)), s.updatedAt, s.updatedBy, s.version],
      );
      if (r.rows.length === 0) return false;
      for (const p of projects) await tx.query(INSERT_PROJECT, projectParams(p));
      return true;
    });
  }
}
