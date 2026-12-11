import type { Metadata } from 'next';
import { DonationForm } from '@/components/DonationForm';
import { ReviewActions } from '@/components/ReviewActions';
import { Empty, Panel, StatusBadge } from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';
import { can, canReview } from '@/lib/shared/access';
import { rupees } from '@/lib/shared/money';

export const metadata: Metadata = { title: 'Donations' };

export default async function DonationsPage() {
  const who = await requirePage('dashboard.view');
  const wb = workbook();
  const [donations, settings] = await Promise.all([wb.donations(), wb.settings()]);
  const rows = [...donations].reverse();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold">Donations</h1>
        <p className="text-muted">
          New donations start as Pending. Someone other than the person who entered it verifies it.
          Nothing is ever deleted; mistakes are voided with a reason.
        </p>
      </div>
      {can(who, 'money.add') && (
        <Panel title="Record a donation">
          <DonationForm methods={settings.paymentMethods} today={today} />
        </Panel>
      )}
      <Panel title={`All donations (${String(rows.length)})`}>
        {rows.length === 0 ? (
          <Empty>No donations recorded yet.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {rows.map((d) => {
              const review = canReview(who, d.enteredBy);
              return (
                <li key={d.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-heading text-lg font-semibold text-primary">
                        {rupees(d.amount)}
                      </span>
                      <StatusBadge status={d.status} />
                      <span>{d.anonymous ? 'Anonymous' : d.donor}</span>
                    </p>
                    <p className="text-sm text-muted">
                      {d.date} · {d.paymentMethod} · ID {d.transactionId || '(refused duplicate)'} ·
                      entered by {d.enteredBy}
                      {d.reviewedBy &&
                        ` · ${d.status === 'Void' ? 'voided' : 'verified'} by ${d.reviewedBy}`}
                    </p>
                    {d.notes && <p className="text-sm">{d.notes}</p>}
                  </div>
                  {d.status !== 'Void' &&
                    (review ? (
                      <ReviewActions
                        url={`/api/donations/${encodeURIComponent(d.id)}`}
                        canVerify={d.status === 'Pending'}
                        canVoid
                      />
                    ) : can(who, 'money.review') && d.status === 'Pending' ? (
                      <p className="text-sm text-muted">
                        You entered this; someone else verifies it.
                      </p>
                    ) : null)}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
