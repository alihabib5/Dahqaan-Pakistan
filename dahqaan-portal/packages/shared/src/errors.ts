import { z } from 'zod';

export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'NOT_SIGNED_IN',
  'NOT_APPROVED',
  'NOT_ALLOWED',
  'NOT_FOUND',
  'CSRF_FAILED',
  'RATE_LIMITED',
  'VERSION_CONFLICT',
  'LAST_SUPER_ADMIN',
  'OWN_ACCOUNT',
  'SIGN_IN_FAILED',
  'STORE_UNAVAILABLE',
  'INTERNAL',
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** The one error shape every API response uses. */
export const ErrorBodySchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    requestId: z.string(),
    fields: z.record(z.string(), z.array(z.string())).optional(),
  }),
});
export type ErrorBody = z.infer<typeof ErrorBodySchema>;
