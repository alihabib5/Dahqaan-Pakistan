import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { Donation, Expense } from '@/lib/shared/schemas';
import { neutralise, toCsv, toPdf, toXlsx } from './exports';
import { buildReport } from './reports';

const d = (o: Partial<Donation>): Donation => ({
  id: 'D1',
  date: '2027-01-10',
  donor: 'Amina',
  anonymous: false,
  amount: 1000,
  paymentMethod: 'JazzCash',
  transactionId: 'TX1',
  receiptLink: '',
  notes: '',
  status: 'Verified',
  enteredBy: 'a',
  enteredAt: '',
  reviewedBy: 'b',
  reviewedAt: '',
  row: 2,
  ...o,
});
const e = (o: Partial<Expense>): Expense => ({
  id: 'E1',
  date: '2027-01-12',
  category: 'Transport',
  description: 'Van',
  amount: 300,
  receiptLink: '',
  status: 'Recorded',
  enteredBy: 'a',
  enteredAt: '',
  row: 2,
  ...o,
});
const data = {
  donations: [
    d({}),
    d({ id: 'D2', date: '2027-02-01', amount: 500, status: 'Pending' }),
    d({ id: 'D3', date: '2027-02-03', amount: 2000, donor: '=HYPERLINK("x")', anonymous: false }),
    d({ id: 'D4', amount: 99, status: 'Void' }),
    d({ id: 'D5', donor: 'Hidden', anonymous: true, amount: 700, date: '2027-02-05' }),
  ],
  expenses: [
    e({}),
    e({ id: 'E2', date: '2027-02-02', amount: 400, category: 'Training' }),
    e({ id: 'E3', amount: 50, status: 'Void' }),
  ],
  settings: {
    goal: 10_000,
    paymentMethods: ['Cash'],
    expenseCategories: ['Transport'],
    orgName: 'Dahqaan Pakistan',
    tagline: 'Empowering Small-Scale Farmers',
    contact: '',
  },
};
const at = new Date('2027-03-01T08:00:00Z');

describe('report', () => {
  it('counts the same figures for all time and per month', () => {
    const all = buildReport(data, null, 'me@x.org', at);
    expect(all.totals).toMatchObject({
      raised: 3700,
      pending: 500,
      spent: 700,
      balance: 3000,
      percent: 37,
    });
    expect(all.byMonth).toEqual([
      { month: '2027-01', raised: 1000, pending: 0, spent: 300, balance: 700 },
      { month: '2027-02', raised: 2700, pending: 500, spent: 400, balance: 2300 },
    ]);
    const feb = buildReport(data, '2027-02', 'me@x.org', at);
    expect(feb.totals).toMatchObject({ raised: 2700, spent: 400, percent: null });
    expect(feb.stamp).toEqual({ by: 'me@x.org', at: '2027-03-01 08:00 UTC', period: '2027-02' });
  });
});

describe('exports', () => {
  const r = buildReport(data, null, 'me@x.org', at);

  it('CSV carries the stamp and screen totals, and cannot run formulas', () => {
    const csv = toCsv(r);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Exported by,me@x.org');
    expect(csv).toContain('Raised (verified donations),3700');
    expect(csv).toContain('Balance,3000');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('Anonymous');
    expect(csv).not.toContain('Hidden');
    expect(neutralise('-5')).toBe("'-5");
    expect(neutralise(-5)).toBe(-5);
  });

  it('XLSX is a real workbook file', async () => {
    const buf = await toXlsx(r);
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    expect(buf.length).toBeGreaterThan(1000);
  });

  it('PDF opens, is titled and paginates long lists', async () => {
    const logo = new Uint8Array(readFileSync('public/brand/dahqaan-full-white.png'));
    const one = await PDFDocument.load(await toPdf(r, logo));
    expect(one.getTitle()).toContain('All time');
    const many = buildReport(
      {
        ...data,
        donations: Array.from({ length: 200 }, (_, i) => d({ id: `D${String(i)}`, donor: 'نام' })),
      },
      null,
      'me',
      at,
    );
    expect((await PDFDocument.load(await toPdf(many))).getPageCount()).toBeGreaterThan(2);
  });
});
