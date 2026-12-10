import type { Grant, User } from './domain/user';

/** Port for account storage. Phase 3 adds the Google Sheets adapter (personal spreadsheet). */
export interface UsersRepository {
  listUsers(): Promise<User[]>;
  findUser(id: string): Promise<User | null>;
  findByGoogleSub(sub: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  insertUser(user: User): Promise<void>;
  /** Fails with VERSION_CONFLICT unless the stored version is user.version - 1. */
  updateUser(user: User): Promise<void>;
  listGrants(userId?: string): Promise<Grant[]>;
  insertGrant(grant: Grant): Promise<void>;
  revokeGrant(grantId: string, at: string): Promise<void>;
}
