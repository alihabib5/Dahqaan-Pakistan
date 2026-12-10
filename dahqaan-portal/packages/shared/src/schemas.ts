import { z } from 'zod';
import { RoleSchema } from './roles';

export const IdSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, 'Not a valid id');

export const UserStatusSchema = z.enum(['pending', 'approved', 'suspended']);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const RoleGrantDtoSchema = z.object({
  id: IdSchema,
  role: RoleSchema,
  projectId: IdSchema.nullable(),
  grantedBy: IdSchema.nullable(),
  grantedAt: z.iso.datetime(),
});
export type RoleGrantDto = z.infer<typeof RoleGrantDtoSchema>;

export const UserDtoSchema = z.object({
  id: IdSchema,
  email: z.email(),
  name: z.string(),
  status: UserStatusSchema,
  createdAt: z.iso.datetime(),
  version: z.number().int().positive(),
  grants: z.array(RoleGrantDtoSchema),
});
export type UserDto = z.infer<typeof UserDtoSchema>;

export const MeDtoSchema = z.object({
  user: UserDtoSchema,
  csrfToken: z.string(),
});
export type MeDto = z.infer<typeof MeDtoSchema>;

export const UpdateUserStatusBodySchema = z.object({
  status: z.enum(['approved', 'suspended']),
  version: z.number().int().positive(),
});
export type UpdateUserStatusBody = z.infer<typeof UpdateUserStatusBodySchema>;

export const GrantRoleBodySchema = z.object({
  role: RoleSchema,
  projectId: IdSchema.nullable(),
});
export type GrantRoleBody = z.infer<typeof GrantRoleBodySchema>;

// Length only, no character rules (OWASP ASVS 2.1): long passphrases beat forced symbols.
export const NewPasswordSchema = z
  .string()
  .min(12, 'Use at least 12 characters')
  .max(128, 'Use at most 128 characters');

export const PasswordSignUpBodySchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100),
  email: z.email('Enter a valid email address').max(254),
  password: NewPasswordSchema,
});
export type PasswordSignUpBody = z.infer<typeof PasswordSignUpBodySchema>;

export const PasswordSignInBodySchema = z.object({
  email: z.email('Enter a valid email address').max(254),
  password: z.string().min(1, 'Enter your password').max(128),
  returnTo: z.string().max(500).optional(),
});
export type PasswordSignInBody = z.infer<typeof PasswordSignInBodySchema>;

/** Where the browser goes after a successful password sign-in. */
export const SignInResultDtoSchema = z.object({ next: z.string() });
export type SignInResultDto = z.infer<typeof SignInResultDtoSchema>;

export const SessionDtoSchema = z.object({
  id: z.string(),
  current: z.boolean(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  userAgent: z.string(),
});
export type SessionDto = z.infer<typeof SessionDtoSchema>;

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a 6-digit hex colour such as #064925');

export const BrandSchema = z.object({
  orgName: z.string().min(1),
  appName: z.string().min(1),
  colors: z.object({
    primary: hex,
    background: hex,
    highlight: hex,
    secondary: hex,
    chartAccent: hex,
    text: hex,
  }),
  headingFont: z.string().min(1),
  bodyFont: z.string().min(1),
  /** Display time zone for every date, e.g. Asia/Karachi. */
  timeZone: z.string().min(1),
});
export type Brand = z.infer<typeof BrandSchema>;

/** Every module a project can switch on. Overview and Settings are always on. */
export const MODULE_KEYS = [
  'funding',
  'expenses',
  'activities',
  'beneficiaries',
  'documents',
  'team',
  'reports',
  'farmers',
  'customers',
  'roadmap',
] as const;
export const ModuleKeySchema = z.enum(MODULE_KEYS);
export type ModuleKey = z.infer<typeof ModuleKeySchema>;

export const ModuleListSchema = z
  .array(ModuleKeySchema)
  .refine((xs) => new Set(xs).size === xs.length, 'Each module once');

/** Money is whole rupees, never a fraction (brief §6). */
export const RupeesSchema = z
  .number()
  .int('Use whole rupees')
  .positive('Must be more than zero')
  .max(1_000_000_000_000, 'Too large');

const isoDate = z.iso.date('Use a date like 2027-01-31');
const versioned = { version: z.number().int().positive() };

export const PROJECT_TYPES = ['crowdfunding', 'programme', 'relief', 'media', 'other'] as const;
export const ProjectTypeSchema = z.enum(PROJECT_TYPES);
export const ProjectStatusSchema = z.enum(['planned', 'active', 'completed']);

const ProjectFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(100),
  type: ProjectTypeSchema,
  status: ProjectStatusSchema.nullable(),
  goal: RupeesSchema.nullable(),
  start: isoDate.nullable(),
  end: isoDate.nullable(),
  modules: ModuleListSchema,
});
const datesInOrder = (p: { start: string | null; end: string | null }) =>
  !p.start || !p.end || p.start <= p.end;
const DATE_ORDER = { error: 'End must be on or after the start', path: ['end'] };

export const CreateProjectBodySchema = ProjectFieldsSchema.refine(datesInOrder, DATE_ORDER);
export type CreateProjectBody = z.infer<typeof CreateProjectBodySchema>;

export const UpdateProjectBodySchema = ProjectFieldsSchema.extend(versioned).refine(
  datesInOrder,
  DATE_ORDER,
);
export type UpdateProjectBody = z.infer<typeof UpdateProjectBodySchema>;

export const VersionBodySchema = z.object(versioned);

export const ProjectDtoSchema = ProjectFieldsSchema.extend({
  id: IdSchema,
  archivedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  ...versioned,
});
export type ProjectDto = z.infer<typeof ProjectDtoSchema>;

const uniqueList = z
  .array(z.string().trim().min(1).max(60))
  .min(1, 'Add at least one')
  .max(50)
  .refine((xs) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length, 'Each value once');

/** Organisation settings: seeded from portal.config.yaml once, then edited in the app. */
const SettingsFieldsSchema = z.object({
  brand: BrandSchema,
  currency: z.object({
    code: z.string().regex(/^[A-Z]{3}$/, 'Three capital letters, like PKR'),
    prefix: z.string().trim().min(1).max(5),
  }),
  languages: z.array(z.enum(['en', 'ur'])).min(1),
  paymentMethods: uniqueList,
  expenseCategories: uniqueList,
  publicTransparency: z.boolean(),
  publicDonationForm: z.boolean(),
  modules: ModuleListSchema.refine((xs) => xs.length > 0, 'Keep at least one module'),
});

export const UpdateSettingsBodySchema = SettingsFieldsSchema.extend(versioned);
export type UpdateSettingsBody = z.infer<typeof UpdateSettingsBodySchema>;

export const SettingsDtoSchema = SettingsFieldsSchema.extend({
  updatedAt: z.iso.datetime(),
  ...versioned,
});
export type SettingsDto = z.infer<typeof SettingsDtoSchema>;

export const AuditQuerySchema = z.object({
  action: z.string().max(60).optional(),
  actorUserId: IdSchema.optional(),
  projectId: IdSchema.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  before: IdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type AuditQuery = z.infer<typeof AuditQuerySchema>;

export const AuditEntryDtoSchema = z.object({
  id: IdSchema,
  at: z.iso.datetime(),
  actorUserId: IdSchema.nullable(),
  /** The actor's name, so the log reads without a second lookup. */
  actorName: z.string().nullable(),
  action: z.string(),
  resourceType: z.string(),
  resourceId: z.string().nullable(),
  projectId: z.string().nullable(),
  details: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
});
export type AuditEntryDto = z.infer<typeof AuditEntryDtoSchema>;

export const AuditPageDtoSchema = z.object({
  entries: z.array(AuditEntryDtoSchema),
  /** Pass as `before` for the next page; null when there is none. */
  nextCursor: IdSchema.nullable(),
});
export type AuditPageDto = z.infer<typeof AuditPageDtoSchema>;
