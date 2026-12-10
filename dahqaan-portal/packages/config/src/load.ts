import { readFileSync } from 'node:fs';
import { parse, YAMLParseError } from 'yaml';
import type { z } from 'zod';
import { PortalConfigSchema, type PortalConfig } from './schema';

export class ConfigError extends Error {
  constructor(
    readonly file: string,
    readonly problems: readonly string[],
  ) {
    super(`${file} is not valid:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

const formatPath = (path: readonly PropertyKey[]): string =>
  path.reduce<string>(
    (out, key) =>
      typeof key === 'number' ? `${out}[${key}]` : out ? `${out}.${String(key)}` : String(key),
    '',
  );

export const formatIssues = (issues: readonly z.core.$ZodIssue[]): string[] =>
  issues.map((i) => `${formatPath(i.path) || '(root)'}: ${i.message}`);

/** Parses and validates config text. Throws ConfigError listing every problem at once. */
export function parsePortalConfig(text: string, file = 'portal.config.yaml'): PortalConfig {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (e) {
    throw new ConfigError(file, [e instanceof YAMLParseError ? e.message : 'Could not read YAML']);
  }
  const result = PortalConfigSchema.safeParse(raw);
  if (!result.success) throw new ConfigError(file, formatIssues(result.error.issues));
  return result.data;
}

export const loadPortalConfig = (path: string): PortalConfig =>
  parsePortalConfig(readFileSync(path, 'utf8'), path);
