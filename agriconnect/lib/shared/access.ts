import type { Role } from './schemas';

export type Action =
  | 'dashboard.view'
  | 'reports.view'
  | 'money.add'
  | 'money.review'
  | 'users.manage'
  | 'settings.edit';

const RIGHTS: Record<Role, readonly Action[]> = {
  admin: [
    'dashboard.view',
    'reports.view',
    'money.add',
    'money.review',
    'users.manage',
    'settings.edit',
  ],
  finance: ['dashboard.view', 'reports.view', 'money.add', 'money.review'],
  viewer: ['dashboard.view', 'reports.view'],
};

/** Deny by default: unapproved people and unknown actions get nothing. */
export const can = (who: { role: Role; approved: boolean } | null, action: Action): boolean =>
  Boolean(who?.approved && RIGHTS[who.role].includes(action));

/**
 * Separation of duties: nobody verifies or voids a donation they entered. An Admin may, so a
 * one-person team is not stuck; the audit log shows it.
 */
export const canReview = (
  who: { email: string; role: Role; approved: boolean },
  enteredBy: string,
) => can(who, 'money.review') && (who.email !== enteredBy || who.role === 'admin');
