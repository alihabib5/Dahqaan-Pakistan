import { SetMetadata } from '@nestjs/common';
import type { Action } from '@dahqaan/shared';

export const ACCESS_KEY = 'dq:access';

export type AccessRule =
  | { kind: 'public' }
  /** Any signed-in account, including pending ones and admins before their second factor. */
  | { kind: 'signedIn' }
  /** Approved account, second factor done if required, and the policy allows the action. */
  | { kind: 'action'; action: Action; projectParam?: string };

/** No sign-in needed. */
export const Public = () => SetMetadata(ACCESS_KEY, { kind: 'public' } satisfies AccessRule);
export const SignedIn = () => SetMetadata(ACCESS_KEY, { kind: 'signedIn' } satisfies AccessRule);
/** Requires the action; when projectParam is given, the check is scoped to that route param. */
export const Allow = (action: Action, projectParam?: string) =>
  SetMetadata(ACCESS_KEY, {
    kind: 'action',
    action,
    ...(projectParam ? { projectParam } : {}),
  } satisfies AccessRule);
