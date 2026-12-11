import { z } from 'zod';

export const ROLES = [
  'admin',
  'manager',
  'finance',
  'treasurer',
  'field',
  'auditor',
  'viewer',
] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  manager: 'Manager',
  finance: 'Finance',
  treasurer: 'Treasurer',
  field: 'Field Officer',
  auditor: 'Auditor',
  viewer: 'Viewer',
};
export const ROLE_NOTES: Record<Role, string> = {
  admin: 'Everything, including people and settings.',
  manager: 'Records and checks money, changes settings, reads the audit log. Cannot manage people.',
  finance: 'Records donations and expenses, and verifies or voids them.',
  treasurer: 'Verifies or voids donations and expenses. Cannot record new ones.',
  field: 'Records donations and expenses with receipts. Cannot verify, void or download reports.',
  auditor: 'Reads everything, including reports, receipts and the audit log. Changes nothing.',
  viewer: 'Sees the dashboard and downloads reports.',
};

export const DONATION_STATUSES = ['Pending', 'Verified', 'Void'] as const;
export type DonationStatus = (typeof DONATION_STATUSES)[number];
export const EXPENSE_STATUSES = ['Recorded', 'Void'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

/** Money is whole rupees, never a fraction. */
export const RupeesSchema = z
  .number({ error: 'Enter an amount' })
  .int('Use whole rupees')
  .positive('Must be more than zero')
  .max(1_000_000_000, 'Too large');

const isoDate = z.iso.date('Use a date like 2027-01-31');
/** A receipt: empty, or an https link (an uploaded receipt is its Google Drive link). */
const receiptLink = z.union([
  z.literal(''),
  z.url({ protocol: /^https$/, error: 'Use an https:// link' }),
]);
const text = (max: number) => z.string().trim().max(max);

export const DonationInputSchema = z.object({
  date: isoDate,
  donor: text(100),
  anonymous: z.boolean(),
  amount: RupeesSchema,
  paymentMethod: text(40).min(1, 'Pick a payment method'),
  /** Required, except for cash, which gets a generated receipt number. */
  transactionId: text(80),
  notes: text(500),
  receiptLink: receiptLink.default(''),
});
export type DonationInput = z.infer<typeof DonationInputSchema>;

export const ExpenseInputSchema = z.object({
  date: isoDate,
  category: text(40).min(1, 'Pick a category'),
  description: text(300).min(1, 'Say what it was for'),
  amount: RupeesSchema,
  receiptLink,
});
export type ExpenseInput = z.infer<typeof ExpenseInputSchema>;

export const VoidSchema = z.object({ reason: text(200).min(1, 'Give a reason') });

const list = z
  .array(text(40).min(1))
  .min(1, 'Add at least one')
  .refine((xs) => new Set(xs.map((x) => x.toLowerCase())).size === xs.length, 'Each value once');

export const BRAND_DEFAULTS = {
  orgName: 'Dahqaan Pakistan',
  tagline: 'Empowering Small-Scale Farmers',
  contact: '',
};
const contact = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === '' || /^https:\/\/\S+$/.test(v) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), {
    error: 'Use an email address or an https:// link',
  });

export const SettingsSchema = z.object({
  goal: RupeesSchema.nullable(),
  paymentMethods: list,
  expenseCategories: list,
  orgName: z
    .string()
    .trim()
    .min(1, { error: 'Enter a name' })
    .max(80)
    .default(BRAND_DEFAULTS.orgName),
  tagline: z.string().trim().max(120).default(BRAND_DEFAULTS.tagline),
  contact: contact.default(BRAND_DEFAULTS.contact),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const UserAddSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Enter an email address' })),
  name: z.string().trim().max(100).default(''),
  role: z.enum(ROLES),
});

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter an email address' }));
const newPassword = z
  .string()
  .min(10, { error: 'Use at least 10 characters' })
  .max(200, { error: 'Use 200 characters or fewer' });

export const SignUpSchema = z.object({
  email,
  name: z.string().trim().min(1, { error: 'Enter your name' }).max(100),
  password: newPassword,
});
export const PasswordSignInSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Enter your password' }).max(200),
  returnTo: z.string().max(200).optional(),
});
export const PasswordChangeSchema = z.object({
  current: z.string().max(200).default(''),
  next: newPassword,
});

export const UserUpdateSchema = z.object({
  role: z.enum(ROLES),
  approved: z.boolean(),
});

export interface Donation extends DonationInput {
  id: string;
  status: DonationStatus;
  enteredBy: string;
  enteredAt: string;
  reviewedBy: string;
  reviewedAt: string;
  /** Sheet row number, so updates touch the right row. */
  row: number;
}

export interface Expense extends ExpenseInput {
  id: string;
  status: ExpenseStatus;
  enteredBy: string;
  enteredAt: string;
  row: number;
}

export interface User {
  email: string;
  name: string;
  role: Role;
  approved: boolean;
  firstSignIn: string;
  lastSignIn: string;
  /** scrypt hash, '' for Google-only accounts. Never leaves the server. */
  passwordHash: string;
  mustChangePassword: boolean;
  row: number;
}
