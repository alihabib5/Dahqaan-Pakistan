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
