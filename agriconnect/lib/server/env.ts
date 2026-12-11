import 'server-only';
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';

const ServiceAccountSchema = z.object({
  client_email: z.email(),
  private_key: z.string().includes('PRIVATE KEY'),
});

/** The key is a file path on a computer, or the JSON itself on Vercel. */
export function readServiceAccount(v: string) {
  const json = v.trim().startsWith('{') ? v : existsSync(v) ? readFileSync(v, 'utf8') : '';
  try {
    return ServiceAccountSchema.parse(JSON.parse(json));
  } catch {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY must be the key file path or its JSON');
  }
}

const EnvSchema = z.object({
  APP_ORIGIN: z.url().transform((u) => u.replace(/\/$/, '')),
  GOOGLE_CLIENT_ID: z.string().endsWith('.apps.googleusercontent.com'),
  GOOGLE_CLIENT_SECRET: z.string().min(10),
  GOOGLE_SERVICE_ACCOUNT_KEY: z.string().min(1),
  SHEET_ID: z.string().regex(/^[\w-]{20,}$/, 'the id from the Sheet address'),
  SESSION_SECRET: z.string().min(32, 'at least 32 characters'),
  ADMIN_EMAILS: z
    .string()
    .transform((s) =>
      s
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.email()).min(1, 'at least one email')),
});
export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

/** Fails with the names of the wrong settings, never their values. */
export function getEnv(): Env {
  if (cached) return cached;
  const r = EnvSchema.safeParse(process.env);
  if (!r.success)
    throw new Error(
      `AgriConnect settings are wrong or missing: ${r.error.issues.map((i) => `${i.path.join('.')} (${i.message})`).join('; ')}. See .env.example.`,
    );
  cached = r.data;
  return cached;
}
