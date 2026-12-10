import { type Db, iso } from '../../infra/db';
import type { AuditEntry, AuditFilter, AuditRepository } from '../audit.repository';

interface Row {
  id: string;
  at: Date;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  project_id: string | null;
  details: AuditEntry['details'];
  request_id: string | null;
  ip_hash: string | null;
}

export class PostgresAuditRepository implements AuditRepository {
  constructor(private readonly db: Db) {}

  async append(e: AuditEntry) {
    await this.db.query(
      `insert into portal.audit_log
       (id, at, actor_user_id, action, resource_type, resource_id, project_id, details, request_id, ip_hash)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)`,
      [
        e.id,
        e.at,
        e.actorUserId,
        e.action,
        e.resourceType,
        e.resourceId,
        e.projectId,
        JSON.stringify(e.details),
        e.requestId,
        e.ipHash,
      ],
    );
  }

  async list(f: AuditFilter) {
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (column: string, op: string, value: unknown) => {
      params.push(value);
      where.push(`${column} ${op} $${String(params.length)}`);
    };
    if (f.action) add('action', '=', f.action);
    if (f.actorUserId) add('actor_user_id', '=', f.actorUserId);
    if (f.projectId) add('project_id', '=', f.projectId);
    if (f.from) add('at', '>=', f.from);
    if (f.to) add('at', '<=', f.to);
    if (f.before) add('id', '<', f.before);
    params.push(f.limit);
    const r = await this.db.query<Row>(
      `select * from portal.audit_log ${where.length ? `where ${where.join(' and ')}` : ''}
       order by id desc limit $${String(params.length)}`,
      params,
    );
    return r.rows.map((x) => ({
      id: x.id,
      at: iso(x.at),
      actorUserId: x.actor_user_id,
      action: x.action,
      resourceType: x.resource_type,
      resourceId: x.resource_id,
      projectId: x.project_id,
      details: x.details,
      requestId: x.request_id,
      ipHash: x.ip_hash,
    }));
  }
}
