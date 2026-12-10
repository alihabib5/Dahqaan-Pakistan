// Local preview only: runs the real API with a stand-in for Google so screens can be seen
// without OAuth credentials. Never deployed (not part of the build). Who "signs in" is read
// from the file named in PREVIEW_AS_FILE, so the person can be switched without a restart.
import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { loadPortalConfig } from '@dahqaan/config';
import { AppModule } from '../src/app.module';
import { MemoryAuditRepository } from '../src/audit/adapters/memory-audit.repository';
import type { IdentityProvider, VerifiedIdentity } from '../src/auth/identity-provider';
import { configureApp } from '../src/configure-app';
import { loadEnv } from '../src/env';
import { MemoryKvStore } from '../src/infra/kv';
import { MemoryUsersRepository } from '../src/users/adapters/memory-users.repository';

class PreviewIdentityProvider implements IdentityProvider {
  private readonly nonces = new Map<string, string>();
  constructor(
    private readonly origin: string,
    private readonly asFile: string,
  ) {}

  authUrl({ state, nonce }: { state: string; nonce: string }): string {
    const email = readFileSync(this.asFile, 'utf8').trim();
    this.nonces.set(email, nonce);
    return `${this.origin}/api/v1/auth/google/callback?code=${encodeURIComponent(email)}&state=${state}`;
  }

  exchange(code: string): Promise<VerifiedIdentity> {
    const name = code.split('@')[0] ?? code;
    return Promise.resolve({
      sub: `preview-${code}`,
      email: code,
      emailVerified: true,
      name: name.charAt(0).toUpperCase() + name.slice(1),
      nonce: this.nonces.get(code) ?? null,
    });
  }
}

async function main(): Promise<void> {
  const env = loadEnv(process.env);
  if (env.NODE_ENV === 'production') throw new Error('Preview never runs in production.');
  const asFile = process.env.PREVIEW_AS_FILE;
  if (!asFile) throw new Error('Set PREVIEW_AS_FILE');
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.create({
      env,
      config: loadPortalConfig(env.PORTAL_CONFIG_PATH),
      kv: new MemoryKvStore(),
      usersRepository: new MemoryUsersRepository(),
      auditRepository: new MemoryAuditRepository(),
      identityProvider: new PreviewIdentityProvider(env.APP_ORIGIN, asFile),
    }),
    { bufferLogs: true, bodyParser: false },
  );
  configureApp(app);
  await app.listen(env.PORT);
  console.log(`Preview API on ${env.PORT}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
