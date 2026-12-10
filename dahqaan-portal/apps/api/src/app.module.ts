import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { PortalConfig } from '@dahqaan/config';
import { LoggerModule } from 'nestjs-pino';
import { ulid } from 'ulid';
import { PostgresAuditRepository } from './audit/adapters/postgres-audit.repository';
import { AuditController } from './audit/audit.controller';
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
import type { Db } from './infra/db';
import { routesOf } from './openapi/openapi';
import { OpenApiController } from './openapi/openapi.controller';
import { PostgresKvStore } from './infra/kv';
import { PostgresProjectsRepository } from './projects/adapters/postgres-projects.repository';
import { ProjectsController } from './projects/projects.controller';
import { ProjectsService } from './projects/projects.service';
import { PostgresSettingsRepository } from './settings/adapters/postgres-settings.repository';
import { SettingsController } from './settings/settings.controller';
import { SettingsService } from './settings/settings.service';
import {
  AUDIT_REPOSITORY,
  ENV,
  IDENTITY_PROVIDER,
  KV,
  PORTAL_CONFIG,
  PROJECTS_REPOSITORY,
  SETTINGS_REPOSITORY,
  USERS_REPOSITORY,
} from './tokens';
import { PostgresUsersRepository } from './users/adapters/postgres-users.repository';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

/** Everything the app is wired to; tests pass fakes for the adapters. */
export interface AppDeps {
  env: Env;
  config: PortalConfig;
  /** Supabase in deployed environments; PGlite (in-process Postgres) in tests and the preview. */
  db: Db;
  identityProvider: IdentityProvider;
}

/** Every controller; the deny-by-default test walks this list. */
export const CONTROLLERS = [
  AuthController,
  SessionsController,
  UsersController,
  ProjectsController,
  SettingsController,
  AuditController,
  HealthController,
  OpenApiController,
];
OpenApiController.routes = routesOf(CONTROLLERS);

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
        { provide: KV, useValue: new PostgresKvStore(deps.db) },
        { provide: USERS_REPOSITORY, useValue: new PostgresUsersRepository(deps.db) },
        { provide: AUDIT_REPOSITORY, useValue: new PostgresAuditRepository(deps.db) },
        { provide: PROJECTS_REPOSITORY, useValue: new PostgresProjectsRepository(deps.db) },
        { provide: SETTINGS_REPOSITORY, useValue: new PostgresSettingsRepository(deps.db) },
        { provide: IDENTITY_PROVIDER, useValue: deps.identityProvider },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
        AuditService,
        AuthService,
        SessionService,
        UsersService,
        ProjectsService,
        SettingsService,
      ],
    };
  }
}
