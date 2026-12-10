import type { Role, RoleGrant, UserStatus } from '@dahqaan/shared';
import { isOrgWideRole } from '@dahqaan/shared';
import { AppError } from '../../common/app-error';

export interface User {
  id: string;
  googleSub: string | null;
  /** PBKDF2 hash for email-and-password sign-in; null for Google-only accounts. */
  passwordHash: string | null;
  email: string;
  name: string;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  version: number;
}

export interface Grant extends RoleGrant {
  id: string;
  userId: string;
  grantedBy: string | null;
  grantedAt: string;
  revokedAt: string | null;
}

export const activeGrants = (grants: readonly Grant[]): Grant[] =>
  grants.filter((g) => g.revokedAt === null);

export const hasRole = (grants: readonly Grant[], role: Role): boolean =>
  activeGrants(grants).some((g) => g.role === role);

/** Approved accounts holding an active Super Admin grant. */
export const countSuperAdmins = (users: readonly User[], grants: readonly Grant[]): number => {
  const approved = new Set(users.filter((u) => u.status === 'approved').map((u) => u.id));
  return new Set(
    activeGrants(grants)
      .filter((g) => g.role === 'super_admin' && approved.has(g.userId))
      .map((g) => g.userId),
  ).size;
};

const ALLOWED_MOVES: Record<UserStatus, readonly UserStatus[]> = {
  pending: ['approved', 'suspended'],
  approved: ['suspended'],
  suspended: ['approved'],
};

export function assertStatusMove(from: UserStatus, to: UserStatus): void {
  if (!ALLOWED_MOVES[from].includes(to)) {
    throw new AppError('VALIDATION_FAILED', `An account that is ${from} cannot be set to ${to}.`);
  }
}

/** Org-wide roles apply to all projects; the others need exactly one project. */
export function assertGrantScope(role: Role, projectId: string | null): void {
  if (isOrgWideRole(role) && projectId !== null) {
    throw new AppError(
      'VALIDATION_FAILED',
      'This role covers all projects, so leave the project empty.',
      { projectId: ['Must be empty for this role'] },
    );
  }
  if (!isOrgWideRole(role) && projectId === null) {
    throw new AppError('VALIDATION_FAILED', 'Choose the project this role is for.', {
      projectId: ['Required for this role'],
    });
  }
}
