import { beforeEach, describe, expect, it } from 'vitest';
import { MemorySheets } from './memory-sheets';
import { AppError } from './errors';
import { TABS, Workbook } from './workbook';

const donation = (over: Record<string, unknown> = {}) => ({
  date: '2027-01-15',
  donor: 'Amina',
  anonymous: false,
  amount: 5000,
  paymentMethod: 'JazzCash',
  transactionId: 'TX-1001',
  notes: '',
  ...over,
});
const expense = (over: Record<string, unknown> = {}) => ({
  date: '2027-01-20',
  category: 'Transport',
  description: 'Van to Narowal market',
  amount: 1200,
  receiptLink: '',
  ...over,
});
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (e) {
    return e instanceof AppError ? e.code : String(e);
  }
};

let sheets: MemorySheets;
let wb: Workbook;
beforeEach(() => {
  sheets = new MemorySheets();
  wb = new Workbook(sheets, () => new Date('2027-01-15T10:00:00Z'));
});

describe('setting up the sheet', () => {
  it('creates every tab with its header and default settings, once', async () => {
    await wb.ensure();
    await new Workbook(sheets).ensure();
    for (const t of Object.values(TABS)) expect(sheets.data.get(t.name)?.[0]).toEqual(t.header);
    const s = await wb.settings();
    expect(s.goal).toBeNull();
    expect(s.paymentMethods).toContain('Cash');
  });
});

describe('donations', () => {
  it('records a pending donation and adds the month tabs and a summary row', async () => {
    const d = await wb.addDonation(donation(), 'fin@x.org');
    expect(d.status).toBe('Pending');
    expect(sheets.data.has('2027-01 Donations')).toBe(true);
    expect(sheets.data.has('2027-01 Expenses')).toBe(true);
    expect(String(sheets.data.get('2027-01 Donations')?.[1]?.[0])).toContain('FILTER');
    expect(sheets.data.get('Summary')?.some((r) => r[0] === "'2027-01")).toBe(true);
    expect((await wb.audit('x', 'y', 'z', ''), sheets.data.get('Audit log')?.[1]?.[2])).toBe(
      'donation.added',
    );
  });

  it('refuses a duplicate Transaction ID, ignoring case and spaces', async () => {
    await wb.addDonation(donation(), 'a@x.org');
    expect(await code(wb.addDonation(donation({ transactionId: ' tx-1001 ' }), 'b@x.org'))).toBe(
      'DUPLICATE',
    );
    expect(await wb.donations(true)).toHaveLength(1);
  });

  it('when two arrive at once, keeps the first and voids the second', async () => {
    const [a, b] = await Promise.all([
      code(wb.addDonation(donation(), 'a@x.org')),
      code(new Workbook(sheets).addDonation(donation(), 'b@x.org')),
    ]);
    expect([a, b].sort()).toEqual(['DUPLICATE', 'ok']);
    const rows = await wb.donations(true);
    expect(rows.filter((d) => d.status !== 'Void')).toHaveLength(1);
    expect(rows.filter((d) => d.transactionId === 'TX-1001')).toHaveLength(1);
  });

  it('gives cash a receipt number and requires an ID otherwise', async () => {
    const d = await wb.addDonation(
      donation({ paymentMethod: 'Cash', transactionId: '' }),
      'a@x.org',
    );
    expect(d.transactionId).toMatch(/^CASH-20270115-/);
    expect(await code(wb.addDonation(donation({ transactionId: '' }), 'a@x.org'))).toBe(
      'VALIDATION_FAILED',
    );
  });

  it('refuses fractions, unknown methods and a missing donor name', async () => {
    expect(await code(wb.addDonation(donation({ amount: 10.5 }), 'a'))).toBe('VALIDATION_FAILED');
    expect(await code(wb.addDonation(donation({ paymentMethod: 'Bitcoin' }), 'a'))).toBe(
      'VALIDATION_FAILED',
    );
    expect(await code(wb.addDonation(donation({ donor: '' }), 'a'))).toBe('VALIDATION_FAILED');
    const anon = await wb.addDonation(donation({ donor: 'Hidden', anonymous: true }), 'a');
    expect(anon.donor).toBe('');
  });

  it('moves Pending → Verified → Void and nothing else', async () => {
    const d = await wb.addDonation(donation(), 'a@x.org');
    await wb.reviewDonation(d.id, 'Verified', 'b@x.org');
    expect(await code(wb.reviewDonation(d.id, 'Verified', 'b@x.org'))).toBe('CONFLICT');
    expect(await code(wb.reviewDonation(d.id, 'Void', 'b@x.org'))).toBe('VALIDATION_FAILED');
    await wb.reviewDonation(d.id, 'Void', 'b@x.org', 'bounced');
    expect(await code(wb.reviewDonation(d.id, 'Void', 'b@x.org', 'again'))).toBe('CONFLICT');
    expect(await code(wb.reviewDonation('nope', 'Void', 'b', 'r'))).toBe('NOT_FOUND');
    expect((await wb.donations(true))[0]?.status).toBe('Void');
  });

  it('stops on a hand-edited row it cannot read', async () => {
    await wb.addDonation(donation(), 'a');
    const row = sheets.data.get('Donations')?.[1];
    if (row) row[4] = 'lots';
    expect(await code(wb.donations(true))).toBe('SHEET_UNAVAILABLE');
  });
});

describe('expenses', () => {
  it('records and voids an expense', async () => {
    const e = await wb.addExpense(expense(), 'a');
    expect(await code(wb.addExpense(expense({ category: 'Holiday' }), 'a'))).toBe(
      'VALIDATION_FAILED',
    );
    expect(await code(wb.addExpense(expense({ receiptLink: 'http://x.org' }), 'a'))).toBe(
      'VALIDATION_FAILED',
    );
    expect(await code(wb.voidExpense(e.id, 'a', ''))).toBe('VALIDATION_FAILED');
    await wb.voidExpense(e.id, 'a', 'entered twice');
    expect(await code(wb.voidExpense(e.id, 'a', 'x'))).toBe('CONFLICT');
    expect(await code(wb.voidExpense('nope', 'a', 'x'))).toBe('NOT_FOUND');
  });
});

describe('users and settings', () => {
  it('adds new people as waiting viewers and the bootstrap admin as approved', async () => {
    const admin = await wb.upsertOnSignIn('boss@x.org', 'Boss', true);
    const v = await wb.upsertOnSignIn('new@x.org', 'New', false);
    expect(admin).toMatchObject({ role: 'admin', approved: true });
    expect(v).toMatchObject({ role: 'viewer', approved: false });
    expect((await wb.upsertOnSignIn('new@x.org', '', false)).name).toBe('New');
    expect(await wb.users(true)).toHaveLength(2);
  });

  it('protects your own account and the last admin', async () => {
    await wb.upsertOnSignIn('boss@x.org', 'Boss', true);
    await wb.upsertOnSignIn('fin@x.org', 'Fin', false);
    expect(
      await code(wb.updateUser('boss@x.org', { role: 'viewer', approved: true }, 'boss@x.org')),
    ).toBe('NOT_ALLOWED');
    await wb.updateUser('fin@x.org', { role: 'admin', approved: true }, 'boss@x.org');
    await wb.updateUser('boss@x.org', { role: 'viewer', approved: true }, 'fin@x.org');
    expect(
      await code(wb.updateUser('fin@x.org', { role: 'finance', approved: true }, 'boss@x.org')),
    ).toBe('CONFLICT');
    expect(
      await code(wb.updateUser('ghost@x.org', { role: 'finance', approved: true }, 'boss@x.org')),
    ).toBe('NOT_FOUND');
  });

  it('turns an unknown hand-typed role into viewer', async () => {
    await wb.upsertOnSignIn('a@x.org', 'A', false);
    const row = sheets.data.get('Users')?.[1];
    if (row) row[2] = 'superuser';
    expect((await wb.users(true))[0]?.role).toBe('viewer');
  });

  it('saves settings and refuses bad ones', async () => {
    await wb.updateSettings(
      { goal: 2_000_000, paymentMethods: ['Cash'], expenseCategories: ['Other'] },
      'a',
    );
    expect(await wb.settings()).toEqual({
      goal: 2_000_000,
      paymentMethods: ['Cash'],
      expenseCategories: ['Other'],
    });
    expect(
      await code(
        wb.updateSettings(
          { goal: 1.5, paymentMethods: ['Cash'], expenseCategories: ['Other'] },
          'a',
        ),
      ),
    ).toBe('VALIDATION_FAILED');
    expect(
      await code(
        wb.updateSettings(
          { goal: null, paymentMethods: ['Cash', 'cash'], expenseCategories: ['Other'] },
          'a',
        ),
      ),
    ).toBe('VALIDATION_FAILED');
  });

  it('records sign-ins', async () => {
    await wb.recordSignIn('a@x.org', 'ok');
    expect(sheets.data.get('Sign-ins')?.[1]?.slice(1)).toEqual(['a@x.org', 'ok']);
  });
});

describe('receipts and the Drive connection', () => {
  it('keeps a donation receipt link, and adds the column to older sheets', async () => {
    await sheets.addTab('Donations');
    await sheets.write('Donations', 1, [TABS.donations.header.slice(0, 14)]);
    const link = 'https://drive.google.com/file/d/1AbCdEfGhIjK/view';
    await wb.addDonation(donation({ receiptLink: link }), 'fin@x.org');
    expect(sheets.data.get('Donations')?.[0]?.[14]).toBe('Receipt link');
    expect((await wb.donations(true))[0]?.receiptLink).toBe(link);
  });

  it('stores the sealed Drive grant beside the settings without disturbing them', async () => {
    expect(await wb.driveConnection()).toBe('');
    await wb.setDriveConnection('v1.sealed', 'owner@x.org', 'admin@x.org');
    await wb.updateSettings(
      { goal: 9000, paymentMethods: ['Cash'], expenseCategories: ['Other'] },
      'a',
    );
    expect(await wb.driveConnection()).toBe('v1.sealed');
    expect((await wb.settings()).goal).toBe(9000);
  });
});
