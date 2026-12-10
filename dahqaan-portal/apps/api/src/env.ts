import { z } from 'zod';
import { formatIssues } from '@dahqaan/config';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  /** The web origin users see; the API is reached through its /api/v1 rewrite. */
  APP_ORIGIN: z.url().transform((u) => new URL(u).origin),
  PORTAL_CONFIG_PATH: z.string().default('../../portal.config.yaml'),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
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
  const env = result.data;
  if (
    env.NODE_ENV === 'production' &&
    !(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN)
  ) {
    throw new Error(
      'Environment is not valid:\n  - UPSTASH_REDIS_REST_URL and _TOKEN are required in production',
    );
  }
  return env;
}
