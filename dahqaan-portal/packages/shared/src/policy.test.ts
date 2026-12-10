import { describe, expect, it } from 'vitest';
import { ACTIONS, access, can, type Access, type Action, type Actor } from './policy';
import { ROLES, isOrgWideRole, type Role } from './roles';

/**
 * Independent copy of docs/security.md §3, written by hand so a change to MATRIX must be
 * matched here. Columns: Super Admin, Org Admin, Project Manager, Finance, Field, Auditor.
 * Y = all, o = own, - = none.
 */
const EXPECTED: Record<Action, string> = {
  'org.dashboard.view': 'YY---Y',
  'org.settings.edit': 'YY----',
  'project.create': 'YY----',
  'project.archive': 'YY----',
  'project.view': 'YYYYYY',
  'project.settings.edit': 'YYY---',
  'project.team.manage': 'YYY---',
  'user.manage': 'YY----',
  'user.manageSuper': 'Y-----',
  'session.manageOthers': 'YY----',
  'money.create': 'YYYY--',
  'donation.verify': 'Y-YY--',
  'money.void': 'Y-YY--',
  'donor.details.view': 'YYYY--',
  'field.create': 'YYY-Y-',
  'beneficiary.details.view': 'YYY-o-',
  'agri.create': 'YYY-Y-',
  'agri.details.view': 'YYY-o-',
  'document.manage': 'YYYYY-',
  'roadmap.edit': 'YYY---',
  'report.view': 'YYYY-Y',
  'report.impact.view': 'YYYYYY',
  'audit.view': 'YY---Y',
};

const DECODE: Record<string, Access> = { Y: 'all', o: 'own', '-': 'none' };
const PROJECT = '01JDAHQAAN0000000000000001';
const OTHER_PROJECT = '01JDAHQAAN0000000000000002';
/** Actions that only make sense inside a project. */
const ORG_LEVEL: readonly Action[] = [
  'org.dashboard.view',
  'org.settings.edit',
  'project.create',
  'user.manage',
  'user.manageSuper',
  'session.manageOthers',
  'audit.view',
];

const actorWith = (role: Role, status: Actor['status'] = 'approved'): Actor => ({
  status,
  grants: [{ role, projectId: isOrgWideRole(role) ? null : PROJECT }],
});

describe('policy matrix', () => {
  it('covers every action', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...ACTIONS].sort());
  });

  for (const action of ACTIONS) {
    ROLES.forEach((role, i) => {
      const want = DECODE[EXPECTED[action][i] ?? '-'];
      const where = ORG_LEVEL.includes(action) ? undefined : PROJECT;
      it(`${role} → ${action} = ${want}`, () => {
        // Project roles never pass org-level checks, whatever the matrix says.
        const expected = where === undefined && !isOrgWideRole(role) ? 'none' : want;
        expect(access(actorWith(role), action, where)).toBe(expected);
      });
    });
  }
});

describe('policy scope rules', () => {
  it('denies everything to pending and suspended accounts', () => {
    for (const status of ['pending', 'suspended'] as const) {
      for (const action of ACTIONS) {
        expect(can(actorWith('super_admin', status), action, PROJECT)).toBe(false);
      }
    }
  });

  it('denies a project role on another project (IDOR)', () => {
    expect(can(actorWith('finance_officer'), 'money.create', OTHER_PROJECT)).toBe(false);
    expect(can(actorWith('finance_officer'), 'money.create', PROJECT)).toBe(true);
  });

  it('ignores an org-wide role that was wrongly stored with a project', () => {
    const actor: Actor = {
      status: 'approved',
      grants: [{ role: 'super_admin', projectId: PROJECT }],
    };
    expect(can(actor, 'user.manage')).toBe(false);
  });

  it('takes the strongest grant when an actor holds several', () => {
    const actor: Actor = {
      status: 'approved',
      grants: [
        { role: 'field_officer', projectId: PROJECT },
        { role: 'project_manager', projectId: PROJECT },
      ],
    };
    expect(access(actor, 'beneficiary.details.view', PROJECT)).toBe('all');
  });

  it('denies an actor with no grants', () => {
    expect(can({ status: 'approved', grants: [] }, 'project.view', PROJECT)).toBe(false);
  });
});
