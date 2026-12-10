import type { ModuleKey, ProjectDto } from '@dahqaan/shared';
import { AppError } from '../../common/app-error';
import { type Db, iso, isoOrNull, PG, pgCode } from '../../infra/db';
import type { Project, ProjectsRepository } from '../project';

interface Row {
  id: string;
  name: string;
  type: ProjectDto['type'];
  status: ProjectDto['status'];
  goal: string | null;
  start_date: string | null;
  end_date: string | null;
  modules: ModuleKey[];
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
  updated_by: string | null;
  version: number;
}

// Dates and the bigint goal come back as text, so pg and PGlite agree and nothing shifts by time zone.
const SELECT = `select id, name, type, status, goal::text as goal, start_date::text as start_date,
  end_date::text as end_date, modules, archived_at, created_at, updated_at, updated_by, version
  from portal.projects`;

const toProject = (r: Row): Project => ({
  id: r.id,
  name: r.name,
  type: r.type,
  status: r.status,
  goal: r.goal === null ? null : Number(r.goal),
  start: r.start_date,
  end: r.end_date,
  modules: r.modules,
  archivedAt: isoOrNull(r.archived_at),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
  updatedBy: r.updated_by,
  version: r.version,
});

const duplicateName = (e: unknown): never => {
  if (pgCode(e) === PG.uniqueViolation) {
    throw new AppError('VALIDATION_FAILED', 'A project with this name already exists.', {
      name: ['A project with this name already exists'],
    });
  }
  throw e;
};

export const projectParams = (p: Project): unknown[] => [
  p.id,
  p.name,
  p.type,
  p.status,
  p.goal,
  p.start,
  p.end,
  JSON.stringify(p.modules),
  p.archivedAt,
  p.createdAt,
  p.updatedAt,
  p.updatedBy,
  p.version,
];

export const INSERT_PROJECT = `insert into portal.projects
  (id, name, type, status, goal, start_date, end_date, modules, archived_at, created_at, updated_at, updated_by, version)
  values ($1, $2, $3, $4, $5, $6::date, $7::date, $8::jsonb, $9, $10, $11, $12, $13)`;

export class PostgresProjectsRepository implements ProjectsRepository {
  constructor(private readonly db: Db) {}

  async list() {
    const r = await this.db.query<Row>(`${SELECT} order by lower(name)`, []);
    return r.rows.map(toProject);
  }

  async find(id: string) {
    const r = await this.db.query<Row>(`${SELECT} where id = $1`, [id]);
    return r.rows[0] ? toProject(r.rows[0]) : null;
  }

  async insert(p: Project) {
    await this.db.query(INSERT_PROJECT, projectParams(p)).catch(duplicateName);
  }

  async update(p: Project) {
    const r = await this.db
      .query(
        `update portal.projects set name = $2, type = $3, status = $4, goal = $5,
         start_date = $6::date, end_date = $7::date, modules = $8::jsonb, archived_at = $9,
         updated_at = $11, updated_by = $12, version = $13
         where id = $1 and version = $13 - 1 and $10::timestamptz is not null returning id`,
        projectParams(p),
      )
      .catch(duplicateName);
    if (r.rows.length === 0) {
      if (!(await this.find(p.id))) throw new AppError('NOT_FOUND', 'Project not found.');
      throw new AppError(
        'VERSION_CONFLICT',
        'Someone else changed this project. Reload and try again.',
      );
    }
  }
}
