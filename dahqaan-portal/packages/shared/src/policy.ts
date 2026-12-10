import { z } from 'zod';
import { isOrgWideRole, type Role } from './roles';

/**
 * The single permission matrix (docs/security.md §3). The API enforces it; the web app reads it
 * only to hide controls. An action missing from a role's row is denied.
 */
export const ACTIONS = [
  'org.dashboard.view',
  'org.settings.edit',
  'project.create',
  'project.archive',
  'project.view',
  'project.settings.edit',
  'project.team.manage',
  'user.manage',
  'user.manageSuper',
  'session.manageOthers',
  'money.create',
  'donation.verify',
  'money.void',
  'donor.details.view',
  'field.create',
  'beneficiary.details.view',
  'agri.create',
  'agri.details.view',
  'document.manage',
  'roadmap.edit',
  'report.view',
  'report.impact.view',
  'audit.view',
] as const;

export const ActionSchema = z.enum(ACTIONS);
export type Action = z.infer<typeof ActionSchema>;

/** 'own' means only records the actor entered. */
export type Access = 'all' | 'own' | 'none';

type Row = Partial<Record<Role, Exclude<Access, 'none'>>>;
const ALL_STAFF: Row = {
  super_admin: 'all',
  org_admin: 'all',
  project_manager: 'all',
  finance_officer: 'all',
  field_officer: 'all',
  auditor: 'all',
};

export const MATRIX: Record<Action, Row> = {
  'org.dashboard.view': { super_admin: 'all', org_admin: 'all', auditor: 'all' },
  'org.settings.edit': { super_admin: 'all', org_admin: 'all' },
  'project.create': { super_admin: 'all', org_admin: 'all' },
  'project.archive': { super_admin: 'all', org_admin: 'all' },
  'project.view': ALL_STAFF,
  'project.settings.edit': { super_admin: 'all', org_admin: 'all', project_manager: 'all' },
  'project.team.manage': { super_admin: 'all', org_admin: 'all', project_manager: 'all' },
  'user.manage': { super_admin: 'all', org_admin: 'all' },
  'user.manageSuper': { super_admin: 'all' },
  'session.manageOthers': { super_admin: 'all', org_admin: 'all' },
  'money.create': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    finance_officer: 'all',
  },
  // Super Admin verifies only as cover; "never your own entry" is enforced in the funding domain.
  'donation.verify': { super_admin: 'all', project_manager: 'all', finance_officer: 'all' },
  'money.void': { super_admin: 'all', project_manager: 'all', finance_officer: 'all' },
  'donor.details.view': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    finance_officer: 'all',
  },
  'field.create': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    field_officer: 'all',
  },
  'beneficiary.details.view': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    field_officer: 'own',
  },
  'agri.create': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    field_officer: 'all',
  },
  'agri.details.view': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    field_officer: 'own',
  },
  'document.manage': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    finance_officer: 'all',
    field_officer: 'all',
  },
  'roadmap.edit': { super_admin: 'all', org_admin: 'all', project_manager: 'all' },
  'report.view': {
    super_admin: 'all',
    org_admin: 'all',
    project_manager: 'all',
    finance_officer: 'all',
    auditor: 'all',
  },
  'report.impact.view': ALL_STAFF,
  'audit.view': { super_admin: 'all', org_admin: 'all', auditor: 'all' },
};

export interface RoleGrant {
  role: Role;
  /** null for org-wide roles. */
  projectId: string | null;
}

export interface Actor {
  status: 'pending' | 'approved' | 'suspended';
  grants: readonly RoleGrant[];
}

const RANK: Record<Access, number> = { none: 0, own: 1, all: 2 };

/**
 * What the actor may do. Org-level checks pass no projectId, so project roles never match them;
 * a project role matches only its own project.
 */
export function access(actor: Actor, action: Action, projectId?: string): Access {
  if (actor.status !== 'approved') return 'none';
  let best: Access = 'none';
  for (const grant of actor.grants) {
    const applies = isOrgWideRole(grant.role)
      ? grant.projectId === null
      : projectId !== undefined && grant.projectId === projectId;
    if (!applies) continue;
    const level = MATRIX[action][grant.role] ?? 'none';
    if (RANK[level] > RANK[best]) best = level;
  }
  return best;
}

export const can = (actor: Actor, action: Action, projectId?: string): boolean =>
  access(actor, action, projectId) !== 'none';
