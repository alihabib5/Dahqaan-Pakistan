import type { ErrorCode } from '@dahqaan/shared';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  NOT_SIGNED_IN: 401,
  SIGN_IN_FAILED: 401,
  NOT_APPROVED: 403,
  NOT_ALLOWED: 403,
  CSRF_FAILED: 403,
  OWN_ACCOUNT: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  LAST_SUPER_ADMIN: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  STORE_UNAVAILABLE: 503,
};

/** An expected failure with a code the client can act on and a message a person can read. */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string[]>,
  ) {
    super(message);
    this.status = STATUS[code];
  }
}
