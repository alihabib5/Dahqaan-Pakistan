import { describe, expect, it } from 'vitest';
import { ErrorBodySchema } from './errors';
import { isOrgWideRole } from './roles';
import {
  AuditQuerySchema,
  BrandSchema,
  CreateProjectBodySchema,
  UpdateProjectBodySchema,
  UpdateSettingsBodySchema,
  GrantRoleBodySchema,
  IdSchema,
  PasswordSignInBodySchema,
  PasswordSignUpBodySchema,
  UpdateUserStatusBodySchema,
} from './schemas';

describe('shared schemas', () => {
  it('accepts ULIDs only', () => {
    expect(IdSchema.safeParse('01JDAHQAAN0000000000000001').success).toBe(true);
    expect(IdSchema.safeParse('01jdahqaan0000000000000001').success).toBe(false);
    expect(IdSchema.safeParse('../../etc/passwd').success).toBe(false);
  });

  it('accepts only the two status changes an admin can make', () => {
    expect(UpdateUserStatusBodySchema.safeParse({ status: 'approved', version: 1 }).success).toBe(
      true,
    );
    expect(UpdateUserStatusBodySchema.safeParse({ status: 'pending', version: 1 }).success).toBe(
      false,
    );
    expect(UpdateUserStatusBodySchema.safeParse({ status: 'approved', version: 0 }).success).toBe(
      false,
    );
  });

  it('asks for passphrases by length only', () => {
    const ok = { name: 'Amina', email: 'a@example.org', password: 'twelve chars' };
    expect(PasswordSignUpBodySchema.safeParse(ok).success).toBe(true);
    expect(PasswordSignUpBodySchema.safeParse({ ...ok, password: 'short' }).success).toBe(false);
    expect(PasswordSignUpBodySchema.safeParse({ ...ok, password: 'x'.repeat(129) }).success).toBe(
      false,
    );
    expect(PasswordSignUpBodySchema.safeParse({ ...ok, name: '  ' }).success).toBe(false);
    expect(PasswordSignInBodySchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(
      false,
    );
  });

  it('checks role grants', () => {
    expect(GrantRoleBodySchema.safeParse({ role: 'auditor', projectId: null }).success).toBe(true);
    expect(GrantRoleBodySchema.safeParse({ role: 'owner', projectId: null }).success).toBe(false);
  });

  it('only allows hex colours in the brand, so they are safe to put in CSS', () => {
    const brand = {
      orgName: 'O',
      appName: 'A',
      headingFont: 'Jost',
      bodyFont: 'Source Sans 3',
      timeZone: 'Asia/Karachi',
      colors: {
        primary: '#064925',
        background: '#F6EFDC',
        highlight: '#F2B41D',
        secondary: '#6B4423',
        chartAccent: '#7FA650',
        text: '#17211B',
      },
    };
    expect(BrandSchema.safeParse(brand).success).toBe(true);
    expect(
      BrandSchema.safeParse({
        ...brand,
        colors: { ...brand.colors, primary: 'red;}body{display:none' },
      }).success,
    ).toBe(false);
  });

  it('describes the error shape', () => {
    expect(
      ErrorBodySchema.safeParse({ error: { code: 'NOT_FOUND', message: 'x', requestId: 'r' } })
        .success,
    ).toBe(true);
    expect(
      ErrorBodySchema.safeParse({ error: { code: 'TEAPOT', message: 'x', requestId: 'r' } })
        .success,
    ).toBe(false);
  });

  it('knows which roles cover every project', () => {
    expect(isOrgWideRole('auditor')).toBe(true);
    expect(isOrgWideRole('field_officer')).toBe(false);
  });
});

describe('projects, settings and audit queries', () => {
  const project = {
    name: 'Seed Bank',
    type: 'programme',
    status: null,
    goal: 150000,
    start: '2027-01-01',
    end: '2027-12-31',
    modules: ['funding'],
  };

  it('accepts a project and refuses end before start, fractions and repeated modules', () => {
    expect(CreateProjectBodySchema.safeParse(project).success).toBe(true);
    expect(UpdateProjectBodySchema.safeParse({ ...project, version: 1 }).success).toBe(true);
    const dates = CreateProjectBodySchema.safeParse({ ...project, start: '2028-01-01' });
    expect(dates.error?.issues[0]?.path).toEqual(['end']);
    expect(CreateProjectBodySchema.safeParse({ ...project, goal: 10.5 }).success).toBe(false);
    expect(
      CreateProjectBodySchema.safeParse({ ...project, modules: ['funding', 'funding'] }).success,
    ).toBe(false);
    expect(CreateProjectBodySchema.safeParse({ ...project, start: null }).success).toBe(true);
  });

  it('refuses repeated payment methods in any case, and an empty module list', () => {
    const base = {
      brand: {
        orgName: 'X',
        appName: 'X',
        colors: {
          primary: '#064925',
          background: '#F6EFDC',
          highlight: '#F2B41D',
          secondary: '#6B4423',
          chartAccent: '#7FA650',
          text: '#17211B',
        },
        headingFont: 'Jost',
        bodyFont: 'Source Sans 3',
        timeZone: 'Asia/Karachi',
      },
      currency: { code: 'PKR', prefix: 'Rs' },
      languages: ['en'],
      paymentMethods: ['Cash'],
      expenseCategories: ['Other'],
      publicTransparency: true,
      publicDonationForm: true,
      modules: ['funding'],
      version: 1,
    };
    expect(UpdateSettingsBodySchema.safeParse(base).success).toBe(true);
    expect(
      UpdateSettingsBodySchema.safeParse({ ...base, paymentMethods: ['Cash', 'cash'] }).success,
    ).toBe(false);
    expect(UpdateSettingsBodySchema.safeParse({ ...base, modules: [] }).success).toBe(false);
  });

  it('limits audit pages and reads numbers from the query string', () => {
    expect(AuditQuerySchema.parse({}).limit).toBe(50);
    expect(AuditQuerySchema.parse({ limit: '20' }).limit).toBe(20);
    expect(AuditQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});
