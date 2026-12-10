import { AppError } from '../../common/app-error';
import { type Db, iso, isoOrNull } from '../../infra/db';
import type { Grant, User } from '../domain/user';
import type { UsersRepository } from '../users.repository';

interface UserRow {
  id: string;
  google_sub: string | null;
  password_hash: string | null;
  email: string;
  name: string;
  status: User['status'];
  created_at: Date;
  updated_at: Date;
  updated_by: string | null;
  version: number;
}

interface GrantRow {
  id: string;
  user_id: string;
  role: Grant['role'];
  project_id: string | null;
  granted_by: string | null;
  granted_at: Date;
  revoked_at: Date | null;
}

const toUser = (r: UserRow): User => ({
  id: r.id,
  googleSub: r.google_sub,
  passwordHash: r.password_hash,
  email: r.email,
  name: r.name,
  status: r.status,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
  updatedBy: r.updated_by,
  version: r.version,
});

const toGrant = (r: GrantRow): Grant => ({
  id: r.id,
  userId: r.user_id,
  role: r.role,
  projectId: r.project_id,
  grantedBy: r.granted_by,
  grantedAt: iso(r.granted_at),
  revokedAt: isoOrNull(r.revoked_at),
});

/** Accounts live in portal_personal (personal data), grants in portal. */
export class PostgresUsersRepository implements UsersRepository {
  constructor(private readonly db: Db) {}

  private async one(where: string, value: string): Promise<User | null> {
    const r = await this.db.query<UserRow>(
      `select * from portal_personal.users where ${where} = $1`,
      [value],
    );
    return r.rows[0] ? toUser(r.rows[0]) : null;
  }

  async listUsers() {
    const r = await this.db.query<UserRow>(
      'select * from portal_personal.users order by email',
      [],
    );
    return r.rows.map(toUser);
  }

  findUser(id: string) {
    return this.one('id', id);
  }

  findByGoogleSub(sub: string) {
    return this.one('google_sub', sub);
  }

  findByEmail(email: string) {
    return this.one('email', email.toLowerCase());
  }

  async insertUser(u: User) {
    await this.db.query(
      `insert into portal_personal.users
       (id, google_sub, password_hash, email, name, status, created_at, updated_at, updated_by, version)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        u.id,
        u.googleSub,
        u.passwordHash,
        u.email,
        u.name,
        u.status,
        u.createdAt,
        u.updatedAt,
        u.updatedBy,
        u.version,
      ],
    );
  }

  async updateUser(u: User) {
    const r = await this.db.query(
      `update portal_personal.users set google_sub = $2, password_hash = $3, email = $4, name = $5,
       status = $6, updated_at = $7, updated_by = $8, version = $9
       where id = $1 and version = $9 - 1 returning id`,
      [
        u.id,
        u.googleSub,
        u.passwordHash,
        u.email,
        u.name,
        u.status,
        u.updatedAt,
        u.updatedBy,
        u.version,
      ],
    );
    if (r.rows.length === 0) {
      if (!(await this.findUser(u.id))) throw new AppError('NOT_FOUND', 'Account not found.');
      throw new AppError(
        'VERSION_CONFLICT',
        'Someone else changed this account. Reload and try again.',
      );
    }
  }

  async listGrants(userId?: string) {
    const r = userId
      ? await this.db.query<GrantRow>(
          'select * from portal.role_grants where user_id = $1 order by granted_at',
          [userId],
        )
      : await this.db.query<GrantRow>('select * from portal.role_grants order by granted_at', []);
    return r.rows.map(toGrant);
  }

  async insertGrant(g: Grant) {
    await this.db.query(
      `insert into portal.role_grants (id, user_id, role, project_id, granted_by, granted_at, revoked_at)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [g.id, g.userId, g.role, g.projectId, g.grantedBy, g.grantedAt, g.revokedAt],
    );
  }

  async revokeGrant(grantId: string, at: string) {
    await this.db.query(
      'update portal.role_grants set revoked_at = $2 where id = $1 and revoked_at is null',
      [grantId, at],
    );
  }
}
