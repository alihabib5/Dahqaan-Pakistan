import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { PortalConfig } from '@dahqaan/config';
import { LoggerModule } from 'nestjs-pino';
import { ulid } from 'ulid';
import type { AuditRepository } from './audit/audit.repository';
import { AuditService } from './audit/audit.service';
import { AccessGuard } from './auth/access.guard';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import type { IdentityProvider } from './auth/identity-provider';
import { SessionService } from './auth/session.service';
import { SessionsController } from './auth/sessions.controller';
import { ErrorFilter } from './common/error.filter';
import type { Env } from './env';
import { HealthController } from './health/health.controller';
import type { KvStore } from './infra/kv';
import {
  AUDIT_REPOSITORY,
  ENV,
  IDENTITY_PROVIDER,
  KV,
  PORTAL_CONFIG,
  USERS_REPOSITORY,
} from './tokens';
import type { UsersRepository } from './users/users.repository';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

/** Everything the app is wired to; tests pass fakes for the adapters. */
export interface AppDeps {
  env: Env;
  config: PortalConfig;
  kv: KvStore;
  usersRepository: UsersRepository;
  auditRepository: AuditRepository;
  identityProvider: IdentityProvider;
}

/** Every controller; the deny-by-default test walks this list. */
export const CONTROLLERS = [AuthController, SessionsController, UsersController, HealthController];

const REQUEST_ID = /^[\w-]{8,64}$/;

@Module({})
export class AppModule {
  static create(deps: AppDeps): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: {
            level: deps.env.NODE_ENV === 'test' ? 'silent' : deps.env.LOG_LEVEL,
            genReqId: (req, res) => {
              const given = req.headers['x-request-id'];
              const id = typeof given === 'string' && REQUEST_ID.test(given) ? given : ulid();
              res.setHeader('x-request-id', id);
              return id;
            },
            // No personal data or secrets in logs: drop query strings (OAuth codes) and all headers.
            serializers: {
              req: (req: { id: unknown; method: string; url: string }) => ({
                id: req.id,
                method: req.method,
                path: req.url.split('?')[0],
              }),
              res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
            },
            redact: ['err.config', 'err.response'],
          },
        }),
      ],
      controllers: CONTROLLERS,
      providers: [
        { provide: ENV, useValue: deps.env },
        { provide: PORTAL_CONFIG, useValue: deps.config },
        { provide: KV, useValue: deps.kv },
        { provide: USERS_REPOSITORY, useValue: deps.usersRepository },
        { provide: AUDIT_REPOSITORY, useValue: deps.auditRepository },
        { provide: IDENTITY_PROVIDER, useValue: deps.identityProvider },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
        AuditService,
        AuthService,
        SessionService,
        UsersService,
      ],
    };
  }
}
