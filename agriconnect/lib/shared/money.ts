import type { Donation, Expense } from './schemas';

export interface Totals {
  raised: number;
  pending: number;
  spent: number;
  balance: number;
  goal: number | null;
  /** Whole percent of the goal reached, or null without a goal. */
  percent: number | null;
  remaining: number | null;
  donations: number;
  donors: number;
  expenses: number;
}

const sum = (xs: readonly { amount: number }[]) => xs.reduce((a, x) => a + x.amount, 0);

/** Only Verified donations count as raised; void records never count. Integers in, integers out. */
export function totals(
  donations: readonly Donation[],
  expenses: readonly Expense[],
  goal: number | null,
): Totals {
  const verified = donations.filter((d) => d.status === 'Verified');
  const spentRows = expenses.filter((e) => e.status === 'Recorded');
  const raised = sum(verified);
  const spent = sum(spentRows);
  return {
    raised,
    pending: sum(donations.filter((d) => d.status === 'Pending')),
    spent,
    balance: raised - spent,
    goal,
    percent: goal ? Math.floor((raised * 100) / goal) : null,
    remaining: goal === null ? null : Math.max(goal - raised, 0),
    donations: verified.length,
    donors: new Set(
      verified.map((d) => (d.anonymous ? `anon:${d.id}` : d.donor.trim().toLowerCase())),
    ).size,
    expenses: spentRows.length,
  };
}

export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

/** Records in one month ("2027-01"), or all when month is null. */
export const inMonth = <T extends { date: string }>(xs: readonly T[], month: string | null) =>
  month ? xs.filter((x) => monthOf(x.date) === month) : [...xs];

export function spentByCategory(
  expenses: readonly Expense[],
): { category: string; amount: number }[] {
  const by = new Map<string, number>();
  for (const e of expenses)
    if (e.status === 'Recorded') by.set(e.category, (by.get(e.category) ?? 0) + e.amount);
  return [...by]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export const rupees = (n: number) =>
  `Rs ${n.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;

/** Last 4 characters only, for anything public. */
export const maskTransactionId = (id: string) => (id.length <= 4 ? id : `••••${id.slice(-4)}`);

/** "1 donation", "2 donations". */
export const count = (n: number, one: string, many = `${one}s`) =>
  `${String(n)} ${n === 1 ? one : many}`;
