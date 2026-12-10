import type { z } from 'zod';
import { AppError } from './app-error';

/** Validates untrusted input at the HTTP boundary. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    (fields[key] ??= []).push(issue.message);
  }
  throw new AppError('VALIDATION_FAILED', 'Some details are missing or not valid.', fields);
}
