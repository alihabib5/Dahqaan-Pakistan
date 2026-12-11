import type { Metadata } from 'next';
import { DonationForm } from '@/components/DonationForm';
import { FormPanel } from '@/components/FormPanel';
import { ReviewActions } from '@/components/ReviewActions';
import { Empty, ledger, PageHead, Panel, StatusBadge } from '@/components/ui';
import { receiptStore, requirePage, workbook } from '@/lib/server/app';
import { can, canReview } from '@/lib/shared/access';
import { rupees } from '@/lib/shared/money';
import { receiptHref } from '@/lib/shared/receipt-link';

export const metadata: Metadata = { title: 'Donations' };

export default async function DonationsPage() {
  const who = await requirePage('dashboard.view');
  const wb = workbook();
  const [donations, settings] = await Promise.all([wb.donations(), wb.settings()]);
  const rows = [...donations].reverse();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const adding = can(who, 'money.add');
  const uploads = adding && (await receiptStore()) !== null;

  return (
    <>
      <PageHead
        title="Donations"
        lede="New donations start as Pending. Someone other than the person who entered one verifies it. Nothing is deleted; mistakes are voided with a reason."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {adding && (
          <div className="lg:col-start-2 lg:row-start-1">
            <FormPanel title="Record a donation" startOpen={rows.length === 0}>
              <DonationForm methods={settings.paymentMethods} today={today} uploads={uploads} />
            </FormPanel>
          </div>
        )}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Panel title={`All donations (${String(rows.length)})`}>
            {rows.length === 0 ? (
              <Empty>No donations recorded yet. The first one you record appears here.</Empty>
            ) : (
              <table className={ledger.table}>
                <thead className={ledger.head}>
                  <tr>
                    <th className={ledger.th}>Date</th>
                    <th className={ledger.th}>From</th>
                    <th className={ledger.th}>Reference</th>
                    <th className={`${ledger.th} text-right`}>Amount</th>
                    <th className={ledger.th}>Status</th>
                    <th className={ledger.th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className={ledger.body}>
                  {rows.map((d) => {
                    const review = canReview(who, d.enteredBy);
                    const receipt = receiptHref(d.receiptLink);
                    return (
                      <tr key={d.id} className={ledger.row}>
                        <td data-label="Date" className={`${ledger.cell} whitespace-nowrap`}>
                          {d.date}
                        </td>
                        <td data-label="From" className={ledger.cell}>
                          <span className="block">{d.anonymous ? 'Anonymous' : d.donor}</span>
                          <span className="block text-sm text-muted">{d.paymentMethod}</span>
                        </td>
                        <td data-label="Reference" className={`${ledger.cell} ${ledger.wide}`}>
                          <span className="block font-semibold break-all">
                            {d.transactionId || 'Refused duplicate'}
                          </span>
                          <span className="block text-sm text-muted [overflow-wrap:anywhere]">
                            Entered by {d.enteredBy}
                            {d.reviewedBy &&
                              `, ${d.status === 'Void' ? 'voided' : 'verified'} by ${d.reviewedBy}`}
                          </span>
                          {d.notes && <span className="block text-sm">{d.notes}</span>}
                        </td>
                        <td
                          data-label="Amount"
                          className={`${ledger.cell} font-heading text-lg font-semibold whitespace-nowrap text-primary md:text-right`}
                        >
                          {rupees(d.amount)}
                        </td>
                        <td data-label="Status" className={ledger.cell}>
                          <StatusBadge status={d.status} />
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
                            {d.status !== 'Void' &&
                              (review ? (
                                <ReviewActions
                                  url={`/api/donations/${encodeURIComponent(d.id)}`}
                                  canVerify={d.status === 'Pending'}
                                  canVoid
                                />
                              ) : can(who, 'money.review') && d.status === 'Pending' ? (
                                <span className="text-sm text-muted">
                                  You entered this; someone else verifies it.
                                </span>
                              ) : null)}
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
