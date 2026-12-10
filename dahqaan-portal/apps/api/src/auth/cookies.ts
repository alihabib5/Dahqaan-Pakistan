import type { CookieOptions, Response } from 'express';
import { ABSOLUTE_SECONDS, SESSION_COOKIE } from './session.service';

export const OIDC_COOKIE = '__Host-dq_oidc';

// __Host- cookies must be Secure, Path=/ and have no Domain; browsers treat localhost as secure.
const base: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

export const setSessionCookie = (res: Response, token: string): void => {
  res.cookie(SESSION_COOKIE, token, { ...base, maxAge: ABSOLUTE_SECONDS * 1000 });
};

export const clearSessionCookie = (res: Response): void => {
  res.clearCookie(SESSION_COOKIE, base);
};

export const setLoginCookie = (res: Response, state: string): void => {
  res.cookie(OIDC_COOKIE, state, { ...base, maxAge: 10 * 60 * 1000 });
};

export const clearLoginCookie = (res: Response): void => {
  res.clearCookie(OIDC_COOKIE, base);
};
