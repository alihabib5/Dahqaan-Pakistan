import { RequestMethod } from '@nestjs/common';
import {
  AuditPageDtoSchema,
  AuditQuerySchema,
  BrandSchema,
  CreateProjectBodySchema,
  ErrorBodySchema,
  GrantRoleBodySchema,
  MeDtoSchema,
  PasswordSignInBodySchema,
  PasswordSignUpBodySchema,
  ProjectDtoSchema,
  SessionDtoSchema,
  SettingsDtoSchema,
  SignInResultDtoSchema,
  UpdateProjectBodySchema,
  UpdateSettingsBodySchema,
  UpdateUserStatusBodySchema,
  UserDtoSchema,
  VersionBodySchema,
} from '@dahqaan/shared';
import { z } from 'zod';

interface RouteDoc {
  summary: string;
  /** Who may call it, in words (the guard enforces it). */
  access: string;
  query?: z.ZodType;
  body?: z.ZodType;
  response?: z.ZodType;
}

const ADMIN = 'Super Admin or Org Admin';
const ok = z.object({ status: z.literal('ok') });

/**
 * One entry per route, keyed "Controller.method". The shared zod schemas are the single source:
 * the server validates with them and this document is generated from them, so the two cannot drift.
 */
export const ROUTE_DOCS: Record<string, RouteDoc> = {
  'AuthController.start': {
    summary: 'Start Google sign-in (redirects to Google)',
    access: 'anyone',
  },
  'AuthController.callback': { summary: 'Google sign-in return address', access: 'anyone' },
  'AuthController.logout': { summary: 'Sign out of this browser', access: 'signed in' },
  'AuthController.signUp': {
    summary: 'Create an account with email and password (waits for approval)',
    access: 'anyone',
    body: PasswordSignUpBodySchema,
  },
  'AuthController.passwordSignIn': {
    summary: 'Sign in with email and password',
    access: 'anyone',
    body: PasswordSignInBodySchema,
    response: SignInResultDtoSchema,
  },
  'AuthController.me': {
    summary: 'The signed-in account and its roles',
    access: 'signed in',
    response: MeDtoSchema,
  },
  'SessionsController.mine': {
    summary: 'My sessions',
    access: 'signed in',
    response: z.array(SessionDtoSchema),
  },
  'SessionsController.revokeOthers': { summary: 'End my other sessions', access: 'signed in' },
  'SessionsController.ofUser': {
    summary: "Someone's sessions",
    access: ADMIN,
    response: z.array(SessionDtoSchema),
  },
  'SessionsController.revokeOwn': { summary: 'End one of my sessions', access: 'signed in' },
  'SessionsController.revokeOfUser': { summary: "End someone's session", access: ADMIN },
  'UsersController.list': {
    summary: 'All accounts',
    access: ADMIN,
    response: z.array(UserDtoSchema),
  },
  'UsersController.get': { summary: 'One account', access: ADMIN, response: UserDtoSchema },
  'UsersController.setStatus': {
    summary: 'Approve or suspend an account',
    access: ADMIN,
    body: UpdateUserStatusBodySchema,
    response: UserDtoSchema,
  },
  'UsersController.grant': {
    summary: 'Give a role',
    access: ADMIN,
    body: GrantRoleBodySchema,
    response: UserDtoSchema,
  },
  'UsersController.revoke': { summary: 'Remove a role', access: ADMIN, response: UserDtoSchema },
  'ProjectsController.list': {
    summary: 'Projects I may see',
    access: 'signed in (filtered by role)',
    response: z.array(ProjectDtoSchema),
  },
  'ProjectsController.create': {
    summary: 'Create a project',
    access: ADMIN,
    body: CreateProjectBodySchema,
    response: ProjectDtoSchema,
  },
  'ProjectsController.get': {
    summary: 'One project',
    access: 'anyone with a role on it',
    response: ProjectDtoSchema,
  },
  'ProjectsController.update': {
    summary: "Edit a project's settings",
    access: `${ADMIN}, or its Project Manager`,
    body: UpdateProjectBodySchema,
    response: ProjectDtoSchema,
  },
  'ProjectsController.archive': {
    summary: 'Archive a project',
    access: ADMIN,
    body: VersionBodySchema,
    response: ProjectDtoSchema,
  },
  'ProjectsController.restore': {
    summary: 'Restore a project',
    access: ADMIN,
    body: VersionBodySchema,
    response: ProjectDtoSchema,
  },
  'SettingsController.get': {
    summary: 'Organisation settings',
    access: 'signed in',
    response: SettingsDtoSchema,
  },
  'SettingsController.update': {
    summary: 'Change organisation settings',
    access: ADMIN,
    body: UpdateSettingsBodySchema,
    response: SettingsDtoSchema,
  },
  'AuditController.list': {
    summary: 'Audit log, newest first',
    access: `${ADMIN} or Auditor`,
    query: AuditQuerySchema,
    response: AuditPageDtoSchema,
  },
  'HealthController.live': { summary: 'The server is running', access: 'anyone', response: ok },
  'HealthController.ready': { summary: 'The database answers', access: 'anyone', response: ok },
  'HealthController.brand': {
    summary: 'Name, colours and fonts for the pages',
    access: 'anyone',
    response: BrandSchema,
  },
  'OpenApiController.document': { summary: 'This document', access: 'signed in' },
};

const METHODS: Partial<Record<RequestMethod, string>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
};

const json = (s: z.ZodType, io: 'input' | 'output') =>
  z.toJSONSchema(s, { io, unrepresentable: 'any', target: 'openapi-3.0' });

export interface Route {
  key: string;
  method: string;
  path: string;
}

/** Every route, read from the controllers' own decorators. */
export function routesOf(
  controllers: readonly (abstract new (...args: never[]) => unknown)[],
): Route[] {
  const routes: Route[] = [];
  for (const c of controllers) {
    const base = String(Reflect.getMetadata('path', c) ?? '').replace(/^\/|\/$/g, '');
    const proto = c.prototype as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(proto)) {
      const handler = proto[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const sub = Reflect.getMetadata('path', handler) as string | undefined;
      if (sub === undefined) continue;
      const method = METHODS[Reflect.getMetadata('method', handler) as RequestMethod] ?? 'get';
      const path = ['/api/v1', base, sub.replace(/^\/|\/$/g, '')]
        .filter(Boolean)
        .join('/')
        .replace(/:(\w+)/g, '{$1}');
      routes.push({ key: `${c.name}.${name}`, method, path });
    }
  }
  return routes;
}

export function buildOpenApi(routes: readonly Route[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routes) {
    const doc = ROUTE_DOCS[r.key];
    if (!doc) throw new Error(`No API documentation for ${r.key}`);
    const params = [...r.path.matchAll(/\{(\w+)\}/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
    const query = doc.query
      ? Object.entries((json(doc.query, 'input').properties ?? {}) as Record<string, unknown>).map(
          ([name, schema]) => ({ name, in: 'query', schema }),
        )
      : [];
    (paths[r.path] ??= {})[r.method] = {
      summary: doc.summary,
      description: `Who may call it: ${doc.access}.`,
      ...(params.length + query.length ? { parameters: [...params, ...query] } : {}),
      ...(doc.body
        ? {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: json(doc.body, 'input') } },
            },
          }
        : {}),
      responses: {
        default: {
          description: 'Error',
          content: { 'application/json': { schema: json(ErrorBodySchema, 'output') } },
        },
        ...(doc.response
          ? {
              '2XX': {
                description: 'Success',
                content: { 'application/json': { schema: json(doc.response, 'output') } },
              },
            }
          : { '2XX': { description: 'Success' } }),
      },
    };
  }
  return {
    openapi: '3.0.3',
    info: {
      title: 'Dahqaan Pakistan Portal API',
      version: '1',
      description:
        'Signed-in requests send the session cookie; changes also send X-CSRF-Token and an Origin header.',
    },
    paths,
  };
}
