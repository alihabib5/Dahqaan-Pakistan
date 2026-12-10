import { describe, expect, it } from 'vitest';
import {
  assertGrantScope,
  assertStatusMove,
  countSuperAdmins,
  type Grant,
  type User,
} from './user';

const user = (id: string, status: User['status']): User => ({
  id,
  status,
  googleSub: null,
  passwordHash: null,
  email: `${id}@x.org`,
  name: id,
  createdAt: '',
  updatedAt: '',
  updatedBy: null,
  version: 1,
});
const grant = (userId: string, role: Grant['role'], revokedAt: string | null = null): Grant => ({
  id: `${userId}-${role}`,
  userId,
  role,
  projectId: null,
  grantedBy: null,
  grantedAt: '',
  revokedAt,
});

describe('user rules', () => {
  it('counts only approved accounts with an active Super Admin grant', () => {
    const users = [
      user('a', 'approved'),
      user('b', 'suspended'),
      user('c', 'approved'),
      user('d', 'approved'),
    ];
    const grants = [
      grant('a', 'super_admin'),
      grant('b', 'super_admin'),
      grant('c', 'super_admin', 'then'),
      grant('d', 'org_admin'),
    ];
    expect(countSuperAdmins(users, grants)).toBe(1);
  });

  it('allows only the listed status moves', () => {
    expect(() => assertStatusMove('pending', 'approved')).not.toThrow();
    expect(() => assertStatusMove('suspended', 'approved')).not.toThrow();
    expect(() => assertStatusMove('approved', 'approved')).toThrow();
    expect(() => assertStatusMove('suspended', 'suspended')).toThrow();
  });

  it('checks grant scope', () => {
    expect(() => assertGrantScope('auditor', null)).not.toThrow();
    expect(() => assertGrantScope('auditor', 'p')).toThrow();
    expect(() => assertGrantScope('field_officer', null)).toThrow();
  });
});
