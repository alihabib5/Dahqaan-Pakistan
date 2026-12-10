import type { Actor } from '@dahqaan/shared';
import type { Request } from 'express';
import type { Session } from '../auth/session.service';
import type { Grant, User } from '../users/domain/user';

/** Who is calling, attached by the access guard to every non-public request. */
export interface RequestContext {
  session: Session;
  user: User;
  grants: Grant[];
  actor: Actor;
}

export type AppRequest = Request & { ctx?: RequestContext };

export function contextOf(req: AppRequest): RequestContext {
  if (!req.ctx) throw new Error('Route reached without an access context');
  return req.ctx;
}

/** Our genReqId always sets a string id. */
export const requestIdOf = (req: Request): string | null =>
  typeof req.id === 'string' ? req.id : null;
