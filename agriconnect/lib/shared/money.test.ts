import { describe, expect, it } from 'vitest';
import type { Donation, Expense } from './schemas';
import { can, canReview } from './access';
import { count, inMonth, maskTransactionId, rupees, spentByCategory, totals } from './money';

const d = (
  amount: number,
  status: Donation['status'],
  donor = 'A',
  date = '2027-01-01',
): Donation => ({
  id: `D${String(amount)}${status}${donor}`,
  date,
  donor,
  anonymous: false,
  amount,
  paymentMethod: 'Cash',
  transactionId: 'x',
  receiptLink: '',
  notes: '',
  status,
  enteredBy: '',
  enteredAt: '',
  reviewedBy: '',
  reviewedAt: '',
  row: 0,
});
const e = (
  amount: number,
  status: Expense['status'],
  category = 'Transport',
  date = '2027-01-01',
): Expense => ({
  id: 'E',
  date,
  category,
  description: '',
  amount,
  receiptLink: '',
  status,
  enteredBy: '',
  enteredAt: '',
  row: 0,
});

describe('totals', () => {
  it('counts verified donations only and recorded expenses only', () => {
    const t = totals(
      [d(1000, 'Verified'), d(500, 'Pending'), d(700, 'Void'), d(300, 'Verified', 'b')],
      [e(400, 'Recorded'), e(99, 'Void')],
      2000,
    );
    expect(t).toMatchObject({
      raised: 1300,
      pending: 500,
      spent: 400,
      balance: 900,
      percent: 65,
      remaining: 700,
      donations: 2,
      donors: 2,
      expenses: 1,
    });
  });
  it('has no percent without a goal and never a negative remainder', () => {
    expect(totals([], [], null)).toMatchObject({ percent: null, remaining: null, balance: 0 });
    expect(totals([d(3000, 'Verified')], [], 1000).remaining).toBe(0);
  });
  it('counts each anonymous donation as its own donor', () => {
    const a = { ...d(1, 'Verified'), anonymous: true, id: '1' };
    expect(totals([a, { ...a, id: '2' }], [], null).donors).toBe(2);
  });
});

it('filters by month, groups spending and masks IDs', () => {
  expect(inMonth([d(1, 'Verified', 'a', '2027-02-03'), d(2, 'Verified')], '2027-02')).toHaveLength(
    1,
  );
  expect(inMonth([d(1, 'Verified')], null)).toHaveLength(1);
  expect(
    spentByCategory([
      e(1, 'Recorded', 'A'),
      e(5, 'Recorded', 'B'),
      e(2, 'Recorded', 'A'),
      e(9, 'Void', 'C'),
    ]),
  ).toEqual([
    { category: 'B', amount: 5 },
    { category: 'A', amount: 3 },
  ]);
  expect(maskTransactionId('ABCDEFGH')).toBe('••••EFGH');
  expect(maskTransactionId('ABC')).toBe('ABC');
  expect(rupees(1234567)).toBe('Rs 1,234,567');
  expect([count(1, 'donation'), count(2, 'donation')]).toEqual(['1 donation', '2 donations']);
});

describe('access', () => {
  const who = (role: 'admin' | 'finance' | 'viewer', approved = true, email = 'me') => ({
    role,
    approved,
    email,
  });
  it('denies the unapproved and limits each role', () => {
    expect(can(null, 'dashboard.view')).toBe(false);
    expect(can(who('admin', false), 'dashboard.view')).toBe(false);
    expect(can(who('viewer'), 'money.add')).toBe(false);
    expect(can(who('finance'), 'money.review')).toBe(true);
    expect(can(who('finance'), 'users.manage')).toBe(false);
    expect(can(who('admin'), 'settings.edit')).toBe(true);
  });
  it('stops finance reviewing their own entry, but lets an admin', () => {
    expect(canReview(who('finance'), 'me')).toBe(false);
    expect(canReview(who('finance'), 'other')).toBe(true);
    expect(canReview(who('admin'), 'me')).toBe(true);
    expect(canReview(who('viewer'), 'other')).toBe(false);
  });
});
