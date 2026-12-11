export type ErrorCode =
  | 'NOT_SIGNED_IN'
  | 'NOT_ALLOWED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'DUPLICATE'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'SHEET_UNAVAILABLE';

const STATUS: Record<ErrorCode, number> = {
  NOT_SIGNED_IN: 401,
  NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 400,
  DUPLICATE: 409,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  SHEET_UNAVAILABLE: 503,
};

/** An error that is safe to show: a plain message, never a stack or a Google response. */
export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.status = STATUS[code];
  }
}
