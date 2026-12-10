import 'reflect-metadata';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTROLLERS } from '../src/app.module';
import { ROUTE_DOCS, routesOf } from '../src/openapi/openapi';
import { createTestApp, ROOT_EMAIL, type TestApp } from './helpers';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(async () => {
  await t.app.close();
});

describe('OpenAPI document', () => {
  it('documents every route, and nothing that is not a route', () => {
    const keys = routesOf(CONTROLLERS).map((r) => r.key);
    expect(keys.filter((k) => !ROUTE_DOCS[k])).toEqual([]);
    expect(Object.keys(ROUTE_DOCS).filter((k) => !keys.includes(k))).toEqual([]);
  });

  it('is served to signed-in people only', async () => {
    expect((await request(t.http).get('/api/v1/openapi.json')).status).toBe(401);
    const root = await t.signIn(ROOT_EMAIL);
    const res = await t.get(root, '/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    const project = res.body.paths['/api/v1/projects/{projectId}'];
    expect(project.patch.requestBody.content['application/json'].schema.properties).toHaveProperty(
      'version',
    );
    expect(project.get.parameters[0]).toMatchObject({ name: 'projectId', in: 'path' });
    const auditParams = res.body.paths['/api/v1/audit'].get.parameters as { name: string }[];
    expect(auditParams.map((p) => p.name)).toContain('before');
  });
});
