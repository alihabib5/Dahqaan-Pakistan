import { z } from 'zod';

export const ROLES = ['admin', 'finance', 'viewer'] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  finance: 'Finance',
  viewer: 'Viewer',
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

export const SettingsSchema = z.object({
  goal: RupeesSchema.nullable(),
  paymentMethods: list,
  expenseCategories: list,
});
export type Settings = z.infer<typeof SettingsSchema>;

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
  row: number;
}
