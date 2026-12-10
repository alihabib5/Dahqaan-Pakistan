import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';

/** DATABASE_CA_CERT holds the certificate itself, or the path of the downloaded file. */
export const readCaCert = (v: string | undefined): string | undefined =>
  v && !v.includes('-----BEGIN') && existsSync(v) ? readFileSync(v, 'utf8') : v;
import { formatIssues } from '@dahqaan/config';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  /** The web origin users see; the API is reached through its /api/v1 rewrite. */
  APP_ORIGIN: z.url().transform((u) => new URL(u).origin),
  PORTAL_CONFIG_PATH: z.string().default('../../portal.config.yaml'),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  /** Supabase Transaction pooler address (port 6543), with the database password. */
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'Use a postgresql:// connection string'),
  /** Supabase's root certificate (PEM), so TLS is verified. Not needed for a local database. */
  /** The certificate itself (on Vercel), or a path to the downloaded file (on a computer). */
  DATABASE_CA_CERT: z
    .string()
    .optional()
    .transform(readCaCert)
    .refine((v) => v === undefined || v.includes('-----BEGIN CERTIFICATE-----'), {
      error: 'Not a certificate, or the file was not found. Use the file Supabase gives you.',
    }),
  HASH_SECRET: z.string().min(32, 'Use at least 32 random characters'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(
      `Environment is not valid:\n${formatIssues(result.error.issues)
        .map((p) => `  - ${p}`)
        .join('\n')}`,
    );
  }
  return result.data;
}
