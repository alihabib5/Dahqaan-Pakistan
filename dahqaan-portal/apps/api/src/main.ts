import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { loadPortalConfig } from '@dahqaan/config';
import { AppModule } from './app.module';
import { MemoryAuditRepository } from './audit/adapters/memory-audit.repository';
import { GoogleIdentityProvider } from './auth/identity-provider';
import { configureApp } from './configure-app';
import { loadEnv } from './env';
import { MemoryKvStore, UpstashKvStore } from './infra/kv';
import { MemoryUsersRepository } from './users/adapters/memory-users.repository';

async function bootstrap(): Promise<void> {
  // Local development reads apps/api/.env; hosted environments set real variables instead.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const env = loadEnv(process.env);
  const config = loadPortalConfig(env.PORTAL_CONFIG_PATH);
  if (env.NODE_ENV === 'production') {
    // shortcut: Phase 2 stores accounts in memory; production waits for the Supabase adapter (Phase 3).
    throw new Error('Production needs the Supabase data adapter, which arrives in Phase 3.');
  }
  const kv =
    env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
      ? new UpstashKvStore(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN)
      : new MemoryKvStore();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.create({
      env,
      config,
      kv,
      usersRepository: new MemoryUsersRepository(),
      auditRepository: new MemoryAuditRepository(),
      identityProvider: new GoogleIdentityProvider(
        env.GOOGLE_CLIENT_ID,
        env.GOOGLE_CLIENT_SECRET,
        `${env.APP_ORIGIN}/api/v1/auth/google/callback`,
      ),
    }),
    { bufferLogs: true, bodyParser: false },
  );
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}

bootstrap().catch((e: unknown) => {
  // Config and environment errors list every problem; print them plainly and stop.
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
