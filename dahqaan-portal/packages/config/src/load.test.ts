import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, parsePortalConfig } from './load';

const repoConfig = readFileSync(join(__dirname, '../../../portal.config.yaml'), 'utf8');
/** The real file with a test Super Admin, so tests never depend on the real address. */
const valid = repoConfig.replace(
  /^SUPER_ADMIN_EMAILS:.*$/m,
  'SUPER_ADMIN_EMAILS: [admin@example.org]',
);

const problemsOf = (text: string): readonly string[] => {
  try {
    parsePortalConfig(text);
  } catch (e) {
    if (e instanceof ConfigError) return e.problems;
    throw e;
  }
  throw new Error('expected the config to be rejected');
};

describe('portal config', () => {
  it('refuses to start while SUPER_ADMIN_EMAILS is still the placeholder', () => {
    const unset = repoConfig.replace(/^SUPER_ADMIN_EMAILS:.*$/m, 'SUPER_ADMIN_EMAILS: [email]');
    expect(problemsOf(unset)).toEqual(['SUPER_ADMIN_EMAILS[0]: "email" is not an email address']);
  });

  it('reads bracketed placeholders as unset, never as values', () => {
    const config = parsePortalConfig(valid);
    const agri = config.projects.find((p) => p.name === 'AgriConnect');
    expect(agri).toMatchObject({ goal: null, start: null, end: null, status: 'planned' });
    expect(config.projects.find((p) => p.name === 'Flood Response')?.status).toBeNull();
  });

  it('expands modules: all, and defaults other projects to the core modules', () => {
    const config = parsePortalConfig(valid);
    expect(config.projects[0]?.modules).toHaveLength(10);
    expect(config.projects[1]?.modules).toEqual([
      'funding',
      'expenses',
      'activities',
      'beneficiaries',
      'documents',
      'team',
      'reports',
    ]);
  });

  it('builds the brand from CONFIG', () => {
    expect(parsePortalConfig(valid).brand.colors.primary).toBe('#064925');
  });

  it('explains an unquoted colour (YAML treats # as a comment)', () => {
    const text = valid.replace("primary: '#064925'", 'primary: #064925');
    expect(problemsOf(text)).toEqual([
      'BRAND.primary: Missing. In YAML a # starts a comment, so quote colours: "#064925"',
    ]);
  });

  it('rejects a colour that is not 6-digit hex', () => {
    expect(problemsOf(valid.replace("chart_accent: '#7FA650'", "chart_accent: 'green'"))).toEqual([
      'BRAND.chart_accent: Use a 6-digit hex colour such as #064925',
    ]);
  });

  it('lists every problem at once with its path', () => {
    const text = valid
      .replace('TIMEZONE: Asia/Karachi', 'TIMEZONE: Mars/Base')
      .replace('{ name: KIRAN, type: programme, status: active }', '{ name: KIRAN, type: party }')
      .replace('PUBLIC_TRANSPARENCY: true', 'PUBLIC_TRANSPARENCY: yes please');
    const problems = problemsOf(text);
    expect(problems).toHaveLength(3);
    expect(problems.join('\n')).toMatch(/TIMEZONE: Not a known time zone/);
    expect(problems.join('\n')).toMatch(/PROJECTS\[3\]\.type/);
    expect(problems.join('\n')).toMatch(/PUBLIC_TRANSPARENCY/);
  });

  it('rejects unknown keys, duplicate projects, bad modules and end before start', () => {
    const text = valid
      .replace('HOSTING: vercel', 'HOSTING: vercel\nEXTRA: 1')
      .replace('name: Zindagi Taleem Sey', 'name: Zindagi Zameen Sey');
    const problems = problemsOf(text).join('\n');
    expect(problems).toMatch(/Unrecognized key/);
    const dup = problemsOf(
      valid.replace('name: Zindagi Taleem Sey', 'name: zindagi zameen sey'),
    ).join('\n');
    expect(dup).toMatch(/PROJECTS\[2\]\.name: Project names must be unique/);
    const mods = problemsOf(
      valid
        .replace(
          'MODULES:\n  [funding, expenses, activities, beneficiaries, documents, team, reports, farmers, customers, roadmap]',
          'MODULES: [funding]',
        )
        .replace('modules: all', 'modules: [funding, expenses]'),
    ).join('\n');
    expect(mods).toMatch(/PROJECTS\[0\]\.modules: Module "expenses" is not in MODULES/);
    const dates = problemsOf(
      valid.replace(
        'start: [YYYY-MM-DD],\n      end: [YYYY-MM-DD]',
        'start: 2027-06-01,\n      end: 2027-01-01',
      ),
    ).join('\n');
    expect(dates).toMatch(/PROJECTS\[0\]\.end: end must be on or after start/);
  });

  it('reports broken YAML', () => {
    expect(problemsOf('ORG_NAME: [unclosed')[0]).toMatch(/Flow sequence|Missing|unclosed|end/i);
  });
});
