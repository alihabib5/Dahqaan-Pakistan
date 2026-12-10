import {
  BrandSchema,
  MODULE_KEYS,
  ModuleKeySchema,
  ProjectTypeSchema,
  type ModuleKey,
} from '@dahqaan/shared';
import { z } from 'zod';

/**
 * portal.config.yaml seeds the app once. In YAML, a bracketed placeholder such as `[AMOUNT]`
 * parses as a one-item list; we read that as "unset" (null) and never invent a value.
 */
const placeholder = z.tuple([z.string()]).transform(() => null);

const unsettable = <T extends z.ZodType>(schema: T) => z.union([schema, placeholder]);

const isoDate = z.iso.date({ error: 'Use a date like 2027-01-31' });

const timeZone = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { error: 'Not a known time zone (for example Asia/Karachi)' },
);

const nonEmptyUniqueList = z
  .array(z.string().trim().min(1))
  .min(1, 'Add at least one value')
  .refine(
    (xs) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length,
    'Values must be unique',
  );

// An unquoted colour like `primary: #064925` is a YAML comment, so it arrives as null.
const hex = z.string({
  error: (issue) =>
    issue.input === null || issue.input === undefined
      ? 'Missing. In YAML a # starts a comment, so quote colours: "#064925"'
      : 'Use a 6-digit hex colour in quotes, such as "#064925"',
});

/** Modules for a project that lists none: everything except the AgriConnect-only extras. */
export const DEFAULT_PROJECT_MODULES: readonly ModuleKey[] = MODULE_KEYS.filter(
  (m) => !['farmers', 'customers', 'roadmap'].includes(m),
);

const ProjectSchema = z
  .object({
    name: z.string().trim().min(1),
    type: ProjectTypeSchema,
    status: unsettable(z.enum(['planned', 'active', 'completed', 'archived'])).default(null),
    goal: unsettable(z.number().int('Goal is whole rupees').positive()).default(null),
    start: unsettable(isoDate).default(null),
    end: unsettable(isoDate).default(null),
    modules: z.union([z.literal('all'), z.array(ModuleKeySchema)]).optional(),
  })
  .strict()
  .refine((p) => !p.start || !p.end || p.start <= p.end, {
    error: 'end must be on or after start',
    path: ['end'],
  });

export const RawConfigSchema = z
  .object({
    ORG_NAME: z.string().trim().min(1),
    APP_NAME: z.string().trim().min(1),
    SUPER_ADMIN_EMAILS: z
      .array(z.email({ error: (i) => `"${String(i.input)}" is not an email address` }))
      .min(1, 'Set at least one Super Admin email'),
    TIMEZONE: timeZone,
    CURRENCY: z
      .object({ code: z.string().regex(/^[A-Z]{3}$/), prefix: z.string().min(1) })
      .strict(),
    LANGUAGES: z.array(z.enum(['en', 'ur'])).min(1),
    DATA_STORE: z.literal('postgres', {
      error: 'Only postgres is supported (Supabase); Google Sheets was replaced',
    }),
    HOSTING: z.enum(['vercel']),
    PAYMENT_METHODS: nonEmptyUniqueList,
    EXPENSE_CATEGORIES: nonEmptyUniqueList,
    PUBLIC_TRANSPARENCY: z.boolean(),
    PUBLIC_DONATION_FORM: z.boolean(),
    MODULES: z.array(ModuleKeySchema).min(1),
    PROJECTS: z.array(ProjectSchema),
    BRAND: z
      .object({
        primary: hex,
        background: hex,
        highlight: hex,
        secondary: hex,
        chart_accent: hex,
        text: hex,
        heading_font: z.string().min(1),
        body_font: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export type RawConfig = z.infer<typeof RawConfigSchema>;

export const PortalConfigSchema = RawConfigSchema.transform((c, ctx) => {
  const names = new Set<string>();
  const projects = c.PROJECTS.map((p, i) => {
    const key = p.name.toLowerCase();
    if (names.has(key)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Project names must be unique',
        path: ['PROJECTS', i, 'name'],
      });
    }
    names.add(key);
    const modules =
      p.modules === 'all'
        ? [...c.MODULES]
        : (p.modules ?? DEFAULT_PROJECT_MODULES.filter((m) => c.MODULES.includes(m)));
    for (const m of modules) {
      if (!c.MODULES.includes(m)) {
        ctx.addIssue({
          code: 'custom',
          message: `Module "${m}" is not in MODULES`,
          path: ['PROJECTS', i, 'modules'],
        });
      }
    }
    return { ...p, modules };
  });

  const brand = BrandSchema.safeParse({
    orgName: c.ORG_NAME,
    appName: c.APP_NAME,
    colors: {
      primary: c.BRAND.primary,
      background: c.BRAND.background,
      highlight: c.BRAND.highlight,
      secondary: c.BRAND.secondary,
      chartAccent: c.BRAND.chart_accent,
      text: c.BRAND.text,
    },
    headingFont: c.BRAND.heading_font,
    bodyFont: c.BRAND.body_font,
    timeZone: c.TIMEZONE,
  });
  if (!brand.success) {
    for (const issue of brand.error.issues) {
      const [, colour] = issue.path;
      const key = colour === 'chartAccent' ? 'chart_accent' : String(colour ?? '');
      ctx.addIssue({ code: 'custom', message: issue.message, path: ['BRAND', key] });
    }
    return z.NEVER;
  }

  return {
    orgName: c.ORG_NAME,
    appName: c.APP_NAME,
    superAdminEmails: c.SUPER_ADMIN_EMAILS.map((e) => e.toLowerCase()),
    timeZone: c.TIMEZONE,
    currency: c.CURRENCY,
    languages: c.LANGUAGES,
    dataStore: c.DATA_STORE,
    hosting: c.HOSTING,
    paymentMethods: c.PAYMENT_METHODS,
    expenseCategories: c.EXPENSE_CATEGORIES,
    publicTransparency: c.PUBLIC_TRANSPARENCY,
    publicDonationForm: c.PUBLIC_DONATION_FORM,
    modules: c.MODULES,
    projects,
    brand: brand.data,
  };
});

export type PortalConfig = z.output<typeof PortalConfigSchema>;
