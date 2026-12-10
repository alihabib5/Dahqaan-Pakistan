import { z } from 'zod';

export const ROLES = [
  'super_admin',
  'org_admin',
  'project_manager',
  'finance_officer',
  'field_officer',
  'auditor',
] as const;

export const RoleSchema = z.enum(ROLES);
export type Role = z.infer<typeof RoleSchema>;

/** Roles that apply to every project; the others are granted per project. */
export const ORG_WIDE_ROLES: readonly Role[] = ['super_admin', 'org_admin', 'auditor'];

/** Roles whose accounts must pass a second factor before doing anything. */

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  org_admin: 'Org Admin',
  project_manager: 'Project Manager',
  finance_officer: 'Finance Officer',
  field_officer: 'Field Officer',
  auditor: 'Auditor',
};

export const isOrgWideRole = (role: Role): boolean => ORG_WIDE_ROLES.includes(role);
