import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { loadPortalConfig } from '@dahqaan/config';
import { AppModule } from './app.module';
import { GoogleIdentityProvider } from './auth/identity-provider';
import { configureApp } from './configure-app';
import { loadEnv } from './env';
import { PgDb } from './infra/db';

async function bootstrap(): Promise<void> {
  // Local development reads apps/api/.env; hosted environments set real variables instead.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const env = loadEnv(process.env);
  const config = loadPortalConfig(env.PORTAL_CONFIG_PATH);
  // Migrations are a separate step (pnpm --filter @dahqaan/api migrate), never run at start-up.
  const db = new PgDb(env.DATABASE_URL, env.DATABASE_CA_CERT);
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.create({
      env,
      config,
      db,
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
