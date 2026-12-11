import { type Donation, type Expense, type Settings } from '@/lib/shared/schemas';
import { inMonth, monthOf, spentByCategory, type Totals, totals } from '@/lib/shared/money';

export interface Report {
  title: string;
  brand: { orgName: string; tagline: string; contact: string };
  /** Who, when and which filters: printed on every export. */
  stamp: { by: string; at: string; period: string };
  totals: Totals;
  byCategory: { category: string; amount: number }[];
  byMonth: { month: string; raised: number; pending: number; spent: number; balance: number }[];
  donations: Donation[];
  expenses: Expense[];
}

/** The one place figures are worked out, so the screen and every export agree. */
export function buildReport(
  all: { donations: Donation[]; expenses: Expense[]; settings: Settings },
  month: string | null,
  by: string,
  at: Date,
): Report {
  const donations = inMonth(all.donations, month).sort((a, b) => a.date.localeCompare(b.date));
  const expenses = inMonth(all.expenses, month).sort((a, b) => a.date.localeCompare(b.date));
  const months = [...new Set([...donations, ...expenses].map((x) => monthOf(x.date)))].sort();
  return {
    title: 'AgriConnect funding report',
    brand: {
      orgName: all.settings.orgName,
      tagline: all.settings.tagline,
      contact: all.settings.contact,
    },
    stamp: {
      by,
      at: at.toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
      period: month ?? 'All time',
    },
    // The goal is for the whole campaign, so a single month shows no percent.
    totals: totals(donations, expenses, month ? null : all.settings.goal),
    byCategory: spentByCategory(expenses),
    byMonth: months.map((m) => {
      const t = totals(inMonth(donations, m), inMonth(expenses, m), null);
      return { month: m, raised: t.raised, pending: t.pending, spent: t.spent, balance: t.balance };
    }),
    donations,
    expenses,
  };
}

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
