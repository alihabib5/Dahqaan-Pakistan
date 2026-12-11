import type { Metadata } from 'next';
import { ExpenseForm } from '@/components/ExpenseForm';
import { ReviewActions } from '@/components/ReviewActions';
import { Empty, Panel, StatusBadge } from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';
import { can } from '@/lib/shared/access';
import { rupees } from '@/lib/shared/money';

export const metadata: Metadata = { title: 'Expenses' };

const safeLink = (u: string) => (u.startsWith('https://') ? u : null);

export default async function ExpensesPage() {
  const who = await requirePage('dashboard.view');
  const wb = workbook();
  const [expenses, settings] = await Promise.all([wb.expenses(), wb.settings()]);
  const rows = [...expenses].reverse();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold">Expenses</h1>
        <p className="text-muted">
          Where the money went. Mistakes are voided with a reason, never deleted.
        </p>
      </div>
      {can(who, 'money.add') && (
        <Panel title="Record an expense">
          <ExpenseForm categories={settings.expenseCategories} today={today} />
        </Panel>
      )}
      <Panel title={`All expenses (${String(rows.length)})`}>
        {rows.length === 0 ? (
          <Empty>No expenses recorded yet.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {rows.map((e) => {
              const link = safeLink(e.receiptLink);
              return (
                <li key={e.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-heading text-lg font-semibold text-primary">
                        {rupees(e.amount)}
                      </span>
                      <StatusBadge status={e.status} />
                      <span>{e.category}</span>
                    </p>
                    <p>{e.description}</p>
                    <p className="text-sm text-muted">
                      {e.date} · entered by {e.enteredBy}
                      {link && (
                        <>
                          {' '}
                          ·{' '}
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline"
                          >
                            Receipt
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  {e.status === 'Recorded' && can(who, 'money.review') && (
                    <ReviewActions
                      url={`/api/expenses/${encodeURIComponent(e.id)}`}
                      canVerify={false}
                      canVoid
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
