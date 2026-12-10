import { AppError } from '../../common/app-error';
import type { Grant, User } from '../domain/user';
import type { UsersRepository } from '../users.repository';

// shortcut: in-memory only, lost on restart; replaced by the Sheets adapter in Phase 3.
export class MemoryUsersRepository implements UsersRepository {
  private readonly users = new Map<string, User>();
  private readonly grants = new Map<string, Grant>();

  listUsers() {
    return Promise.resolve([...this.users.values()].map((u) => ({ ...u })));
  }

  findUser(id: string) {
    const u = this.users.get(id);
    return Promise.resolve(u ? { ...u } : null);
  }

  findByGoogleSub(sub: string) {
    const u = [...this.users.values()].find((x) => x.googleSub === sub);
    return Promise.resolve(u ? { ...u } : null);
  }

  findByEmail(email: string) {
    const u = [...this.users.values()].find((x) => x.email === email.toLowerCase());
    return Promise.resolve(u ? { ...u } : null);
  }

  insertUser(user: User) {
    this.users.set(user.id, { ...user });
    return Promise.resolve();
  }

  updateUser(user: User) {
    const current = this.users.get(user.id);
    if (!current) return Promise.reject(new AppError('NOT_FOUND', 'Account not found.'));
    if (current.version !== user.version - 1) {
      return Promise.reject(
        new AppError(
          'VERSION_CONFLICT',
          'Someone else changed this account. Reload and try again.',
        ),
      );
    }
    this.users.set(user.id, { ...user });
    return Promise.resolve();
  }

  listGrants(userId?: string) {
    const all = [...this.grants.values()].map((g) => ({ ...g }));
    return Promise.resolve(userId ? all.filter((g) => g.userId === userId) : all);
  }

  insertGrant(grant: Grant) {
    this.grants.set(grant.id, { ...grant });
    return Promise.resolve();
  }

  revokeGrant(grantId: string, at: string) {
    const g = this.grants.get(grantId);
    if (g) g.revokedAt = at;
    return Promise.resolve();
  }
}
