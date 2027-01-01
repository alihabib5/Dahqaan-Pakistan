import { randomBytes } from 'node:crypto';
import { checkPassword, hashPassword, temporaryPassword } from './passwords';
import {
  type Donation,
  type DonationInput,
  DonationInputSchema,
  type DonationStatus,
  type Expense,
  type ExpenseInput,
  ExpenseInputSchema,
  type Role,
  BRAND_DEFAULTS,
  ROLES,
  type Settings,
  SettingsSchema,
  type User,
} from '@/lib/shared/schemas';
import { monthOf } from '@/lib/shared/money';
import { AppError } from './errors';
import { type Cell, col, type SheetRule, type SheetsClient } from './sheets';

/** Tab layouts. Row 1 is the header; records start on row 2. Column order is part of the sheet's contract. */
export const TABS = {
  donations: {
    name: 'Donations',
    header: [
      'ID',
      'Date',
      'Donor',
      'Anonymous',
      'Amount (PKR)',
      'Payment method',
      'Transaction ID',
      'Notes',
      'Status',
      'Entered by',
      'Entered at',
      'Reviewed by',
      'Reviewed at',
      'Void reason',
      'Receipt link',
    ],
    rules: [{ kind: 'freezeHeader' }, { kind: 'unique', column: 'G' }, { kind: 'warnOnEdit' }],
  },
  expenses: {
    name: 'Expenses',
    header: [
      'ID',
      'Date',
      'Category',
      'Description',
      'Amount (PKR)',
      'Receipt link',
      'Status',
      'Entered by',
      'Entered at',
      'Void reason',
    ],
    rules: [{ kind: 'freezeHeader' }, { kind: 'warnOnEdit' }],
  },
  users: {
    name: 'Users',
    header: [
      'Email',
      'Name',
      'Role',
      'Approved',
      'First sign-in',
      'Last sign-in',
      'Password (hashed, do not edit)',
      'Must change password',
    ],
    rules: [{ kind: 'freezeHeader' }, { kind: 'warnOnEdit' }],
  },
  signIns: {
    name: 'Sign-ins',
    header: ['Time', 'Email', 'Result'],
    rules: [{ kind: 'freezeHeader' }, { kind: 'warnOnEdit' }],
  },
  audit: {
    name: 'Audit log',
    header: ['Time', 'Who', 'Action', 'Record', 'Details'],
    rules: [{ kind: 'freezeHeader' }, { kind: 'warnOnEdit' }],
  },
  settings: {
    name: 'Settings',
    header: ['Setting', 'Value'],
    rules: [{ kind: 'freezeHeader' }, { kind: 'warnOnEdit' }],
  },
  summary: {
    name: 'Summary',
    header: ['AgriConnect summary (formulas; updates itself)'],
    rules: [{ kind: 'warnOnEdit' }],
  },
} satisfies Record<string, { name: string; header: string[]; rules: SheetRule[] }>;

// Defaults for a brand-new sheet, from the organisation's existing lists. The goal stays unset: never invented.
const DEFAULT_SETTINGS: Settings = {
  goal: null,
  paymentMethods: ['Bank transfer', 'JazzCash', 'Easypaisa', 'Raast', 'Cash'],
  expenseCategories: [
    'Transport',
    'Storage',
    'Packaging',
    'Technology',
    'Field team',
    'Training',
    'Relief',
    'Production',
    'Other',
  ],
  ...BRAND_DEFAULTS,
};

// Encrypted with the session secret, so people who can read the sheet cannot use it.
const DRIVE_LABEL = 'Drive connection (encrypted, do not edit)';

const monthTab = (month: string, kind: 'Donations' | 'Expenses') => `${month} ${kind}`;
const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
const str = (c: Cell | undefined) => (c === undefined ? '' : String(c)).trim();
const num = (c: Cell | undefined) => (typeof c === 'number' ? c : Number(str(c).replace(/,/g, '')));
const yes = (c: Cell | undefined) => c === true || str(c).toLowerCase() === 'yes';
const sameId = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// shortcut: each server instance caches reads for 5 s (Google allows about 60 reads a minute per account). Another instance's change can take that long to show; writes always re-read first.
const CACHE_MS = 5_000;

export class Workbook {
  private ready: Promise<void> | null = null;
  private cache = new Map<string, { at: number; rows: Cell[][] }>();

  constructor(
    private readonly sheets: SheetsClient,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Creates any missing tab with its header and rules. Safe to run again. */
  ensure(): Promise<void> {
    this.ready ??= this.setUp().catch((e: unknown) => {
      this.ready = null;
      throw e;
    });
    return this.ready;
  }

  private async setUp() {
    const existing = new Set(await this.sheets.tabs());
    // Receipt link was added to Donations later: refresh that header on sheets made before it.
    if (existing.has(TABS.donations.name))
      await this.sheets.write(TABS.donations.name, 1, [TABS.donations.header], 'raw');
    // Password columns were added to Users later.
    if (existing.has(TABS.users.name))
      await this.sheets.write(TABS.users.name, 1, [TABS.users.header], 'raw');
    for (const t of Object.values(TABS)) {
      if (existing.has(t.name) || !(await this.claimTab(t.name))) continue;
      await this.sheets.write(t.name, 1, [t.header], 'raw');
      await this.sheets.setRules(t.name, t.rules);
      if (t === TABS.settings) await this.writeSettings(DEFAULT_SETTINGS);
      if (t === TABS.summary) await this.writeSummary([]);
    }
  }

  /** Adds a tab; false if another server added it first (two instances can start at once). */
  private async claimTab(name: string): Promise<boolean> {
    try {
      await this.sheets.addTab(name);
      return true;
    } catch (e) {
      if ((await this.sheets.tabs()).includes(name)) return false;
      throw e;
    }
  }

  // ---------- reading ----------

  private async rows(
    tab: { name: string; header: string[] },
    fresh = false,
  ): Promise<{ row: number; cells: Cell[] }[]> {
    await this.ensure();
    const hit = this.cache.get(tab.name);
    let rows = hit && !fresh && Date.now() - hit.at < CACHE_MS ? hit.rows : null;
    if (!rows) {
      rows = await this.sheets.read(tab.name, 2, tab.header.length);
      this.cache.set(tab.name, { at: Date.now(), rows });
    }
    return rows
      .map((cells, i) => ({ row: i + 2, cells }))
      .filter((r) => r.cells.some((c) => str(c) !== ''));
  }

  private forget(...tabs: { name: string }[]) {
    for (const t of tabs) this.cache.delete(t.name);
  }

  private parse<T>(tab: string, row: number, make: () => T): T {
    try {
      return make();
    } catch {
      throw new AppError(
        'SHEET_UNAVAILABLE',
        `Row ${row} of the "${tab}" tab is not valid. Undo the hand edit in the sheet.`,
      );
    }
  }

  async donations(fresh = false): Promise<Donation[]> {
    return (await this.rows(TABS.donations, fresh)).map(({ row, cells: c }) =>
      this.parse('Donations', row, () => {
        const status = str(c[8]) as DonationStatus;
        if (!['Pending', 'Verified', 'Void'].includes(status)) throw new Error('status');
        const amount = num(c[4]);
        if (!Number.isInteger(amount) || amount <= 0) throw new Error('amount');
        return {
          id: str(c[0]),
          date: str(c[1]),
          donor: str(c[2]),
          anonymous: yes(c[3]),
          amount,
          paymentMethod: str(c[5]),
          transactionId: str(c[6]),
          notes: str(c[7]),
          status,
          enteredBy: str(c[9]),
          enteredAt: str(c[10]),
          reviewedBy: str(c[11]),
          reviewedAt: str(c[12]),
          receiptLink: str(c[14]),
          row,
        };
      }),
    );
  }

  async expenses(fresh = false): Promise<Expense[]> {
    return (await this.rows(TABS.expenses, fresh)).map(({ row, cells: c }) =>
      this.parse('Expenses', row, () => {
        const status = str(c[6]);
        if (status !== 'Recorded' && status !== 'Void') throw new Error('status');
        const amount = num(c[4]);
        if (!Number.isInteger(amount) || amount <= 0) throw new Error('amount');
        return {
          id: str(c[0]),
          date: str(c[1]),
          category: str(c[2]),
          description: str(c[3]),
          amount,
          receiptLink: str(c[5]),
          status,
          enteredBy: str(c[7]),
          enteredAt: str(c[8]),
          row,
        };
      }),
    );
  }

  async users(fresh = false): Promise<User[]> {
    return (await this.rows(TABS.users, fresh)).map(({ row, cells: c }) => {
      const role = str(c[2]).toLowerCase() as Role;
      return {
        email: str(c[0]).toLowerCase(),
        name: str(c[1]),
        // An unknown role typed by hand becomes the safest one.
        role: ROLES.includes(role) ? role : 'viewer',
        approved: yes(c[3]),
        firstSignIn: str(c[4]),
        lastSignIn: str(c[5]),
        passwordHash: str(c[6]),
        mustChangePassword: yes(c[7]),
        row,
      };
    });
  }

  async settings(): Promise<Settings> {
    const rows = await this.rows(TABS.settings);
    const value = (label: string) => str(rows.find((r) => str(r.cells[0]) === label)?.cells[1]);
    const items = (s: string) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    const goal = value('Goal (PKR)');
    const parsed = SettingsSchema.safeParse({
      goal: goal === '' || goal === 'Not set' ? null : num(goal),
      paymentMethods: items(value('Payment methods')),
      expenseCategories: items(value('Expense categories')),
      // Older sheets have no branding rows; blanks fall back to the defaults.
      orgName: value('Organisation name') || undefined,
      tagline: rows.some((r) => str(r.cells[0]) === 'Tagline') ? value('Tagline') : undefined,
      contact: value('Contact') || undefined,
    });
    if (!parsed.success)
      throw new AppError(
        'SHEET_UNAVAILABLE',
        'The "Settings" tab is not valid. Undo the hand edit in the sheet.',
      );
    return parsed.data;
  }

  // ---------- writing ----------

  private stamp() {
    return this.now().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  }

  /** Newest first. Read-only: the log is append-only. */
  async auditLog(limit = 200) {
    const rows = await this.rows(TABS.audit, true);
    return rows
      .slice(-limit)
      .reverse()
      .map(({ row, cells }) => ({
        row,
        time: str(cells[0]),
        who: str(cells[1]),
        action: str(cells[2]),
        record: str(cells[3]),
        details: str(cells[4]),
      }));
  }

  async audit(who: string, action: string, record: string, details: string) {
    await this.sheets.append(TABS.audit.name, [[this.stamp(), who, action, record, details]]);
  }

  async recordSignIn(email: string, result: string) {
    await this.ensure();
    await this.sheets.append(TABS.signIns.name, [[this.stamp(), email, result]]);
  }

  async addDonation(raw: unknown, by: string): Promise<Donation> {
    const input = validate(DonationInputSchema, raw);
    const settings = await this.settings();
    if (!settings.paymentMethods.includes(input.paymentMethod))
      throw new AppError('VALIDATION_FAILED', 'Pick a payment method from the list.', {
        paymentMethod: 'Pick one from the list',
      });
    const cash = input.paymentMethod.toLowerCase() === 'cash';
    // Cash has no bank reference, so it gets a receipt number that is unique by construction.
    const transactionId =
      input.transactionId || (cash ? newId(`CASH-${input.date.replace(/-/g, '')}`) : '');
    if (!transactionId)
      throw new AppError('VALIDATION_FAILED', 'Enter the Transaction ID.', {
        transactionId: 'Required (except for cash)',
      });
    if (!input.anonymous && !input.donor)
      throw new AppError('VALIDATION_FAILED', 'Enter the donor’s name, or tick Anonymous.', {
        donor: 'Required unless anonymous',
      });

    const duplicate = () =>
      new AppError('DUPLICATE', 'This Transaction ID is already recorded.', {
        transactionId: 'Already recorded',
      });
    if (
      (await this.donations(true)).some(
        (d) => d.transactionId && sameId(d.transactionId, transactionId),
      )
    )
      throw duplicate();

    const d: Donation = {
      ...input,
      donor: input.anonymous ? '' : input.donor,
      transactionId,
      id: newId('D'),
      status: 'Pending',
      enteredBy: by,
      enteredAt: this.stamp(),
      reviewedBy: '',
      reviewedAt: '',
      row: 0,
    };
    await this.sheets.append(TABS.donations.name, [this.donationRow(d)]);
    this.forget(TABS.donations);

    // Two people may submit the same ID at the same moment: both pass the check above. Read back;
    // the earlier row wins, and the later one is voided with its ID cleared (money rows are never deleted).
    const after = await this.donations(true);
    const mine = after.find((x) => x.id === d.id);
    const first = after.find((x) => x.transactionId && sameId(x.transactionId, transactionId));
    if (!mine)
      throw new AppError(
        'SHEET_UNAVAILABLE',
        'The donation could not be confirmed in the sheet. Check it before trying again.',
      );
    if (first && first.id !== d.id) {
      await this.sheets.write(
        TABS.donations.name,
        mine.row,
        [
          this.donationRow(
            {
              ...mine,
              transactionId: '',
              status: 'Void',
              reviewedBy: 'system',
              reviewedAt: this.stamp(),
            },
            `Refused: duplicate of Transaction ID ${transactionId}`,
          ),
        ],
        'raw',
      );
      this.forget(TABS.donations);
      await this.audit(by, 'donation.refused_duplicate', d.id, `Transaction ID ${transactionId}`);
      throw duplicate();
    }
    await this.audit(by, 'donation.added', d.id, `${String(d.amount)} PKR, ${d.paymentMethod}`);
    await this.ensureMonth(monthOf(d.date));
    return { ...d, row: mine.row };
  }

  /** Pending → Verified or Void; Verified → Void. Nothing else, and never deleted. */
  async reviewDonation(
    id: string,
    to: 'Verified' | 'Void',
    by: string,
    reason = '',
  ): Promise<Donation> {
    const d = (await this.donations(true)).find((x) => x.id === id);
    if (!d) throw new AppError('NOT_FOUND', 'Donation not found.');
    const allowed = d.status === 'Pending' || (d.status === 'Verified' && to === 'Void');
    if (!allowed)
      throw new AppError(
        'CONFLICT',
        `A ${d.status.toLowerCase()} donation cannot be marked ${to.toLowerCase()}.`,
      );
    if (to === 'Void' && !reason.trim())
      throw new AppError('VALIDATION_FAILED', 'Give a reason.', { reason: 'Required' });
    // shortcut: read-then-write, so two reviewers acting in the same second could both succeed (last write wins). Fine for a small finance team; add a lock if that changes.
    const next: Donation = { ...d, status: to, reviewedBy: by, reviewedAt: this.stamp() };
    await this.sheets.write(
      TABS.donations.name,
      d.row,
      [this.donationRow(next, reason.trim())],
      'raw',
    );
    this.forget(TABS.donations);
    await this.audit(
      by,
      to === 'Verified' ? 'donation.verified' : 'donation.voided',
      id,
      reason.trim(),
    );
    return next;
  }

  async addExpense(raw: unknown, by: string): Promise<Expense> {
    const input = validate(ExpenseInputSchema, raw);
    const settings = await this.settings();
    if (!settings.expenseCategories.includes(input.category))
      throw new AppError('VALIDATION_FAILED', 'Pick a category from the list.', {
        category: 'Pick one from the list',
      });
    const e: Expense = {
      ...input,
      id: newId('E'),
      status: 'Recorded',
      enteredBy: by,
      enteredAt: this.stamp(),
      row: 0,
    };
    await this.sheets.append(TABS.expenses.name, [this.expenseRow(e)]);
    this.forget(TABS.expenses);
    await this.audit(by, 'expense.added', e.id, `${String(e.amount)} PKR, ${e.category}`);
    await this.ensureMonth(monthOf(e.date));
    return e;
  }

  async voidExpense(id: string, by: string, reason: string): Promise<void> {
    const e = (await this.expenses(true)).find((x) => x.id === id);
    if (!e) throw new AppError('NOT_FOUND', 'Expense not found.');
    if (e.status === 'Void') throw new AppError('CONFLICT', 'This expense is already void.');
    if (!reason.trim())
      throw new AppError('VALIDATION_FAILED', 'Give a reason.', { reason: 'Required' });
    await this.sheets.write(
      TABS.expenses.name,
      e.row,
      [this.expenseRow({ ...e, status: 'Void' }, reason.trim())],
      'raw',
    );
    this.forget(TABS.expenses);
    await this.audit(by, 'expense.voided', id, reason.trim());
  }

  /** First sign-in adds the person: approved Admin if listed in ADMIN_EMAILS, otherwise a waiting Viewer. */
  async upsertOnSignIn(email: string, name: string, isBootstrapAdmin: boolean): Promise<User> {
    const users = await this.users(true);
    const found = users.find((u) => u.email === email);
    const at = this.stamp();
    if (found) {
      const u = {
        ...found,
        name: name || found.name,
        firstSignIn: found.firstSignIn || at,
        lastSignIn: at,
        // Sign-up does not prove who owns an email; Google does. A password set before approval may
        // be a stranger's, so the owner sets a new one from the account page.
        ...(found.approved ? {} : { passwordHash: '', mustChangePassword: false }),
      };
      await this.sheets.write(TABS.users.name, u.row, [this.userRow(u)], 'raw');
      this.forget(TABS.users);
      return u;
    }
    const u: User = {
      email,
      name,
      role: isBootstrapAdmin ? 'admin' : 'viewer',
      approved: isBootstrapAdmin,
      firstSignIn: at,
      lastSignIn: at,
      passwordHash: '',
      mustChangePassword: false,
      row: 0,
    };
    await this.sheets.append(TABS.users.name, [this.userRow(u)]);
    this.forget(TABS.users);
    await this.audit(
      email,
      'user.joined',
      email,
      isBootstrapAdmin ? 'admin from ADMIN_EMAILS' : 'waiting for approval',
    );
    return u;
  }

  /** An admin adds someone ahead of their first sign-in; they get this role as soon as they sign in. */
  async addUser(add: { email: string; name: string; role: Role }, by: string): Promise<void> {
    const users = await this.users(true);
    if (users.some((u) => u.email === add.email))
      throw new AppError('DUPLICATE', 'This person is already on the list.', {
        email: 'Already added',
      });
    const u: User = {
      ...add,
      approved: true,
      firstSignIn: '',
      lastSignIn: '',
      passwordHash: '',
      mustChangePassword: false,
      row: 0,
    };
    await this.sheets.append(TABS.users.name, [this.userRow(u)]);
    this.forget(TABS.users);
    await this.audit(by, 'user.added', add.email, `role ${add.role}`);
  }

  /**
   * Self sign-up with a password. Nobody proves they own the email, so: never for an address
   * already on the list or in ADMIN_EMAILS, and always a waiting Viewer an admin must approve.
   */
  async signUp(
    s: { email: string; name: string; password: string },
    adminEmails: readonly string[],
  ): Promise<User> {
    const users = await this.users(true);
    if (adminEmails.includes(s.email) || users.some((u) => u.email === s.email))
      throw new AppError(
        'DUPLICATE',
        'This email already has an account. Sign in, or ask an admin to reset your password.',
        { email: 'Already has an account' },
      );
    const at = this.stamp();
    const u: User = {
      email: s.email,
      name: s.name,
      role: 'viewer',
      approved: false,
      firstSignIn: at,
      lastSignIn: at,
      passwordHash: await hashPassword(s.password),
      mustChangePassword: false,
      row: 0,
    };
    await this.sheets.append(TABS.users.name, [this.userRow(u)]);
    this.forget(TABS.users);
    await this.audit(s.email, 'user.signed_up', s.email, 'password account, waiting for approval');
    return u;
  }

  /** One message for a wrong email or a wrong password, so neither is confirmed. */
  async passwordSignIn(email: string, password: string): Promise<User> {
    const found = (await this.users(true)).find((u) => u.email === email);
    if (!(await checkPassword(password, found?.passwordHash ?? '')) || !found) {
      await this.recordSignIn(email, 'failed (password)');
      throw new AppError('NOT_SIGNED_IN', 'Wrong email or password.');
    }
    const u = {
      ...found,
      firstSignIn: found.firstSignIn || this.stamp(),
      lastSignIn: this.stamp(),
    };
    await this.sheets.write(TABS.users.name, u.row, [this.userRow(u)], 'raw');
    this.forget(TABS.users);
    await this.recordSignIn(
      email,
      u.approved ? 'signed in (password)' : 'signed in (password), waiting for approval',
    );
    return u;
  }

  /** The current password is needed unless the account has none yet (a Google account adding one). */
  async changePassword(email: string, current: string, next: string): Promise<User> {
    const u = (await this.users(true)).find((x) => x.email === email);
    if (!u) throw new AppError('NOT_FOUND', 'User not found.');
    if (u.passwordHash && !(await checkPassword(current, u.passwordHash)))
      throw new AppError('VALIDATION_FAILED', 'Your current password is not right.', {
        current: 'Not right',
      });
    const w = { ...u, passwordHash: await hashPassword(next), mustChangePassword: false };
    await this.sheets.write(TABS.users.name, u.row, [this.userRow(w)], 'raw');
    this.forget(TABS.users);
    await this.audit(email, 'password.changed', email, '');
    return w;
  }

  /** An admin sets a one-time password for someone who forgot theirs; they choose a new one at sign-in. */
  async resetPassword(email: string, by: string): Promise<string> {
    if (email === by)
      throw new AppError('NOT_ALLOWED', 'Change your own password from your account page.');
    const u = (await this.users(true)).find((x) => x.email === email);
    if (!u) throw new AppError('NOT_FOUND', 'User not found.');
    const temp = temporaryPassword();
    const w = { ...u, passwordHash: await hashPassword(temp), mustChangePassword: true };
    await this.sheets.write(TABS.users.name, u.row, [this.userRow(w)], 'raw');
    this.forget(TABS.users);
    await this.audit(by, 'password.reset', email, 'one-time password issued');
    return temp;
  }

  async updateUser(
    email: string,
    change: { role: Role; approved: boolean },
    by: string,
  ): Promise<void> {
    if (email === by)
      throw new AppError('NOT_ALLOWED', 'Another admin has to change your own account.');
    const users = await this.users(true);
    const u = users.find((x) => x.email === email);
    if (!u) throw new AppError('NOT_FOUND', 'User not found.');
    const next = { ...u, ...change };
    const adminsLeft = users
      .map((x) => (x.email === email ? next : x))
      .filter((x) => x.role === 'admin' && x.approved);
    if (adminsLeft.length === 0)
      throw new AppError('CONFLICT', 'The last Admin cannot be removed.');
    await this.sheets.write(TABS.users.name, u.row, [this.userRow(next)], 'raw');
    this.forget(TABS.users);
    await this.audit(
      by,
      'user.changed',
      email,
      `role ${change.role}, ${change.approved ? 'approved' : 'not approved'}`,
    );
  }

  async updateSettings(raw: unknown, by: string): Promise<void> {
    const s = validate(SettingsSchema, raw);
    await this.ensure();
    await this.writeSettings(s);
    await this.audit(
      by,
      'settings.changed',
      'Settings',
      `goal ${s.goal === null ? 'not set' : String(s.goal)}`,
    );
  }

  /** The sealed Google Drive connection (row 5 of Settings), or '' when Drive is not connected. */
  async driveConnection(): Promise<string> {
    const rows = await this.rows(TABS.settings);
    return str(rows.find((r) => str(r.cells[0]) === DRIVE_LABEL)?.cells[1]);
  }

  async setDriveConnection(sealed: string, account: string, by: string) {
    await this.ensure();
    await this.sheets.write(TABS.settings.name, 5, [[DRIVE_LABEL, sealed]], 'raw');
    this.forget(TABS.settings);
    await this.audit(by, 'drive.connected', 'Settings', `receipts saved to ${account}'s Drive`);
  }

  private async writeSettings(s: Settings) {
    await this.sheets.write(
      TABS.settings.name,
      2,
      [
        ['Goal (PKR)', s.goal ?? 'Not set'],
        ['Payment methods', s.paymentMethods.join(', ')],
        ['Expense categories', s.expenseCategories.join(', ')],
      ],
      'raw',
    );
    // Row 5 holds the Drive connection; branding starts at row 6.
    await this.sheets.write(
      TABS.settings.name,
      6,
      [
        ['Organisation name', s.orgName],
        ['Tagline', s.tagline],
        ['Contact', s.contact],
      ],
      'raw',
    );
    this.forget(TABS.settings);
  }

  /** The first record in a month creates its two view tabs (formulas over the master tabs) and a Summary row. */
  private async ensureMonth(month: string) {
    const tabs = new Set(await this.sheets.tabs());
    if (tabs.has(monthTab(month, 'Donations'))) return;
    for (const [kind, master] of [
      ['Donations', TABS.donations],
      ['Expenses', TABS.expenses],
    ] as const) {
      const name = monthTab(month, kind);
      if (tabs.has(name) || !(await this.claimTab(name))) continue;
      await this.sheets.write(name, 1, [master.header], 'raw');
      const last = col(master.header.length);
      await this.sheets.write(
        name,
        2,
        [
          [
            `=IFERROR(FILTER('${master.name}'!A2:${last}, LEFT('${master.name}'!B2:B, 7) = "${month}"), "No records yet")`,
          ],
        ],
        'formula',
      );
      await this.sheets.setRules(name, [{ kind: 'freezeHeader' }, { kind: 'warnOnEdit' }]);
    }
    const months = [
      ...new Set(
        [...tabs, monthTab(month, 'Donations')]
          .map((t) => /^(\d{4}-\d{2}) Donations$/.exec(t)?.[1])
          .filter((m): m is string => Boolean(m)),
      ),
    ].sort();
    await this.writeSummary(months);
  }

  /** Rewrites the Summary tab: overall figures, then one formula row per month. */
  private async writeSummary(months: string[]) {
    const D = `'${TABS.donations.name}'`;
    const E = `'${TABS.expenses.name}'`;
    const S = `'${TABS.settings.name}'`;
    const rows: Cell[][] = [
      ['Goal (PKR)', `=IFERROR(VALUE(${S}!B2), "Not set")`],
      ['Raised (verified only)', `=SUMIFS(${D}!E:E, ${D}!I:I, "Verified")`],
      ['Spent', `=SUMIFS(${E}!E:E, ${E}!G:G, "Recorded")`],
      ['Balance', '=B3-B4'],
      ['Percent of goal', '=IFERROR(B3/B2, "")'],
      [
        'Duplicate Transaction IDs (must be 0)',
        `=SUMPRODUCT((${D}!G2:G<>"")*(COUNTIF(${D}!G2:G, ${D}!G2:G)>1))`,
      ],
      [],
      ['Month', 'Raised (verified)', 'Pending', 'Spent', 'Balance', 'Donations', 'Expenses'],
      ...months.map((m, i) => {
        const r = 10 + i;
        return [
          `'${m}`,
          `=SUMIFS(${D}!E:E, ${D}!I:I, "Verified", ${D}!B:B, "${m}*")`,
          `=SUMIFS(${D}!E:E, ${D}!I:I, "Pending", ${D}!B:B, "${m}*")`,
          `=SUMIFS(${E}!E:E, ${E}!G:G, "Recorded", ${E}!B:B, "${m}*")`,
          `=B${String(r)}-D${String(r)}`,
          `=COUNTIFS(${D}!I:I, "Verified", ${D}!B:B, "${m}*")`,
          `=COUNTIFS(${E}!G:G, "Recorded", ${E}!B:B, "${m}*")`,
        ];
      }),
    ];
    await this.sheets.write(TABS.summary.name, 2, rows, 'formula');
  }

  private donationRow(d: Donation, voidReason = ''): Cell[] {
    return [
      d.id,
      d.date,
      d.donor,
      d.anonymous ? 'Yes' : 'No',
      d.amount,
      d.paymentMethod,
      d.transactionId,
      d.notes,
      d.status,
      d.enteredBy,
      d.enteredAt,
      d.reviewedBy,
      d.reviewedAt,
      voidReason,
      d.receiptLink,
    ];
  }

  private expenseRow(e: Expense, voidReason = ''): Cell[] {
    return [
      e.id,
      e.date,
      e.category,
      e.description,
      e.amount,
      e.receiptLink,
      e.status,
      e.enteredBy,
      e.enteredAt,
      voidReason,
    ];
  }

  private userRow(u: User): Cell[] {
    return [
      u.email,
      u.name,
      u.role,
      u.approved ? 'Yes' : 'No',
      u.firstSignIn,
      u.lastSignIn,
      u.passwordHash,
      u.mustChangePassword ? 'Yes' : 'No',
    ];
  }
}

/** Validates untrusted input; field messages say exactly what to fix. */
export function validate<T>(
  schema: {
    safeParse(
      x: unknown,
    ):
      | { success: true; data: T }
      | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
  },
  raw: unknown,
): T {
  const r = schema.safeParse(raw);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.map(String).join('.') || '_'] ??= i.message;
  throw new AppError(
    'VALIDATION_FAILED',
    Object.values(fields)[0] ?? 'Some details are not valid.',
    fields,
  );
}

export type { DonationInput, ExpenseInput };
