import type { Metadata } from 'next';
import { ExpenseForm } from '@/components/ExpenseForm';
import { FormPanel } from '@/components/FormPanel';
import { ReviewActions } from '@/components/ReviewActions';
import { Empty, ledger, PageHead, Panel, StatusBadge } from '@/components/ui';
import { receiptStore, requirePage, workbook } from '@/lib/server/app';
import { can } from '@/lib/shared/access';
import { rupees } from '@/lib/shared/money';
import { receiptHref } from '@/lib/shared/receipt-link';

export const metadata: Metadata = { title: 'Expenses' };

export default async function ExpensesPage() {
  const who = await requirePage('dashboard.view');
  const wb = workbook();
  const [expenses, settings] = await Promise.all([wb.expenses(), wb.settings()]);
  const rows = [...expenses].reverse();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const adding = can(who, 'money.add');
  const uploads = adding && (await receiptStore()) !== null;

  return (
    <>
      <PageHead
        title="Expenses"
        lede="Where the money went. Mistakes are voided with a reason, never deleted."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {adding && (
          <div className="lg:col-start-2 lg:row-start-1">
            <FormPanel title="Record an expense" startOpen={rows.length === 0}>
              <ExpenseForm
                categories={settings.expenseCategories}
                today={today}
                uploads={uploads}
              />
            </FormPanel>
          </div>
        )}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Panel title={`All expenses (${String(rows.length)})`}>
            {rows.length === 0 ? (
              <Empty>No expenses recorded yet. The first one you record appears here.</Empty>
            ) : (
              <table className={ledger.table}>
                <thead className={ledger.head}>
                  <tr>
                    <th className={ledger.th}>Date</th>
                    <th className={ledger.th}>What for</th>
                    <th className={`${ledger.th} text-right`}>Amount</th>
                    <th className={ledger.th}>Status</th>
                    <th className={ledger.th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={ledger.body}>
                  {rows.map((e) => {
                    const receipt = receiptHref(e.receiptLink);
                    return (
                      <tr key={e.id} className={ledger.row}>
                        <td data-label="Date" className={`${ledger.cell} whitespace-nowrap`}>
                          {e.date}
                        </td>
                        <td data-label="What for" className={`${ledger.cell} ${ledger.wide}`}>
                          <span className="block">{e.description}</span>
                          <span className="block text-sm text-muted">
                            {e.category}, entered by {e.enteredBy}
                          </span>
                        </td>
                        <td
                          data-label="Amount"
                          className={`${ledger.cell} font-heading text-lg font-semibold whitespace-nowrap text-primary md:text-right`}
                        >
                          {rupees(e.amount)}
                        </td>
                        <td data-label="Status" className={ledger.cell}>
                          <StatusBadge status={e.status} />
                        </td>
                        <td className={`${ledger.cell} ${ledger.wide} max-md:before:hidden`}>
                          <div className="flex flex-wrap items-center gap-2 md:justify-end">
                            {receipt && (
                              <a
                                href={receipt}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center rounded-control px-2 font-semibold text-primary underline underline-offset-4"
                              >
                                Receipt
                              </a>
                            )}
                            {e.status === 'Recorded' && can(who, 'money.review') && (
                              <ReviewActions
                                url={`/api/expenses/${encodeURIComponent(e.id)}`}
                                canVerify={false}
                                canVoid
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
