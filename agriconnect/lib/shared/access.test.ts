import { describe, expect, it } from 'vitest';
import { type Action, can, canReview } from './access';
import { ROLES, type Role } from './schemas';

const ACTIONS: Action[] = [
  'dashboard.view',
  'reports.view',
  'money.add',
  'money.review',
  'users.manage',
  'settings.edit',
  'audit.view',
];

// The whole table, written out, so any change to a role's rights is a deliberate one.
const EXPECTED: Record<Role, Action[]> = {
  admin: ACTIONS,
  manager: [
    'dashboard.view',
    'reports.view',
    'money.add',
    'money.review',
    'settings.edit',
    'audit.view',
  ],
  finance: ['dashboard.view', 'reports.view', 'money.add', 'money.review'],
  treasurer: ['dashboard.view', 'reports.view', 'money.review'],
  field: ['dashboard.view', 'money.add'],
  auditor: ['dashboard.view', 'reports.view', 'audit.view'],
  viewer: ['dashboard.view', 'reports.view'],
};

describe('roles', () => {
  for (const role of ROLES)
    for (const action of ACTIONS)
      it(`${role} ${EXPECTED[role].includes(action) ? 'may' : 'may not'} ${action}`, () => {
        expect(can({ role, approved: true }, action)).toBe(EXPECTED[role].includes(action));
      });

  it('gives nothing to anyone not approved, whatever the role', () => {
    for (const role of ROLES)
      for (const action of ACTIONS) expect(can({ role, approved: false }, action)).toBe(false);
    expect(can(null, 'dashboard.view')).toBe(false);
  });

  it('lets nobody but an Admin review a donation they entered', () => {
    for (const role of ROLES) {
      const who = { email: 'me@x.org', role, approved: true };
      expect(canReview(who, 'me@x.org')).toBe(role === 'admin');
      expect(canReview(who, 'other@x.org')).toBe(EXPECTED[role].includes('money.review'));
    }
  });
});
