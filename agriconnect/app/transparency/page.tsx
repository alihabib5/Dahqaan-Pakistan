import type { Metadata } from 'next';
import { Bar, Empty, ledger, Logo, Panel, Stat, StatStrip } from '@/components/ui';
import { brand, workbook } from '@/lib/server/app';
import { count, maskTransactionId, rupees, spentByCategory, totals } from '@/lib/shared/money';

export const metadata: Metadata = {
  title: 'Where the money goes',
  robots: { index: true, follow: true },
};
export const dynamic = 'force-dynamic';

async function load() {
  try {
    const wb = workbook();
    const [donations, expenses, settings] = await Promise.all([
      wb.donations(),
      wb.expenses(),
      wb.settings(),
    ]);
    return {
      t: totals(donations, expenses, settings.goal),
      byCategory: spentByCategory(expenses),
      // An explicit allow-list: no names, contacts, notes or who entered what.
      recent: donations
        .filter((d) => d.status === 'Verified')
        .slice(-10)
        .reverse()
        .map((d) => ({
          id: d.id,
          date: d.date,
          amount: d.amount,
          method: d.paymentMethod,
          ref: maskTransactionId(d.transactionId),
        })),
    };
  } catch {
    return null;
  }
}

/** Public: verified totals only. */
export default async function Transparency() {
  const [data, b] = await Promise.all([load(), brand()]);
  return (
    <>
      <header className="bg-primary pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto max-w-5xl px-4 pt-6 pb-10 sm:px-8 sm:pt-8 sm:pb-14">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Logo white />
            <a
              href="/sign-in"
              className="inline-flex min-h-11 items-center rounded-control border border-white/40 px-4 font-semibold hover:bg-white/10"
            >
              Team sign-in
            </a>
          </div>
          <h1 className="mt-10 font-heading text-4xl font-semibold text-white [overflow-wrap:break-word] sm:text-5xl">
            Where every rupee goes
          </h1>
          <p className="mt-3 max-w-xl text-lg text-white/85">
            Every donation and expense for AgriConnect, recorded as it happens.
          </p>
          {data && (
            <div className="mt-8 max-w-xl">
              <p className="text-white/85">Raised so far, checked by our finance team</p>
              <p className="font-heading text-5xl font-semibold text-highlight sm:text-6xl">
                {rupees(data.t.raised)}
              </p>
              {data.t.goal !== null && data.t.percent !== null ? (
                <div className="mt-4 space-y-2">
                  <Bar
                    tall
                    onDark
                    percent={data.t.percent}
                    label={`${String(data.t.percent)}% of the goal raised`}
                  />
                  <p className="text-white/85">
                    {data.t.percent}% of the {rupees(data.t.goal)} goal,{' '}
                    {rupees(data.t.remaining ?? 0)} to go
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-white/85">The funding goal has not been set yet.</p>
              )}
            </div>
          )}
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
        {!data ? (
          <Empty>The figures cannot be loaded right now. Please try again in a few minutes.</Empty>
        ) : (
          <>
            <StatStrip>
              <Stat
                label="Spent"
                value={rupees(data.t.spent)}
                note={count(data.t.expenses, 'expense')}
              />
              <Stat label="Balance" value={rupees(data.t.balance)} note="Raised minus spent" />
              <Stat
                label="Verified donations"
                value={String(data.t.donations)}
                note={
                  data.t.donations > 0
                    ? `Average ${rupees(Math.round(data.t.raised / data.t.donations))}`
                    : 'None yet'
                }
              />
              <Stat
                label="Waiting to be checked"
                value={rupees(data.t.pending)}
                note="Not counted until verified"
              />
            </StatStrip>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <Panel title="Spending by category">
                {data.byCategory.length === 0 ? (
                  <Empty>No spending recorded yet.</Empty>
                ) : (
                  <ul className="space-y-4">
                    {data.byCategory.map((c) => (
                      <li key={c.category} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <span>{c.category}</span>
                          <span className="font-semibold whitespace-nowrap tabular-nums">
                            {rupees(c.amount)}
                          </span>
                        </div>
                        <Bar percent={data.t.spent > 0 ? (c.amount / data.t.spent) * 100 : 0} />
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Latest verified donations">
                {data.recent.length === 0 ? (
                  <Empty>No verified donations yet.</Empty>
                ) : (
                  <table className={ledger.table}>
                    <thead className={ledger.head}>
                      <tr>
                        <th className={ledger.th}>Date</th>
                        <th className={ledger.th}>Method</th>
                        <th className={ledger.th}>Reference</th>
                        <th className={`${ledger.th} text-right`}>Amount</th>
                      </tr>
                    </thead>
                    <tbody className={ledger.body}>
                      {data.recent.map((d) => (
                        <tr key={d.id} className={ledger.row}>
                          <td data-label="Date" className={`${ledger.cell} whitespace-nowrap`}>
                            {d.date}
                          </td>
                          <td data-label="Method" className={ledger.cell}>
                            {d.method}
                          </td>
                          <td data-label="Reference" className={`${ledger.cell} tabular-nums`}>
                            {d.ref}
                          </td>
                          <td
                            data-label="Amount"
                            className={`${ledger.cell} font-heading text-lg font-semibold whitespace-nowrap text-primary tabular-nums md:text-right`}
                          >
                            {rupees(d.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Panel>
            </div>

            <Panel title="How we count">
              <ul className="grid gap-3 sm:grid-cols-3">
                <li>Only donations our finance team has checked are counted as raised.</li>
                <li>Donor names are never shown. References show only the last 4 characters.</li>
                <li>Records are never deleted. A mistake is cancelled with a written reason.</li>
              </ul>
            </Panel>
          </>
        )}
      </main>

      <footer className="mx-auto max-w-5xl space-y-1 px-4 pb-10 text-sm text-muted sm:px-8">
        <p>Run by {b.orgName} with small-scale farmers. Figures update as they are recorded.</p>
        <p className="flex flex-wrap gap-x-5">
          <a
            className="inline-flex min-h-11 items-center underline underline-offset-4"
            href="/privacy"
          >
            Privacy policy
          </a>
          <a
            className="inline-flex min-h-11 items-center underline underline-offset-4"
            href="/terms"
          >
            Terms of use
          </a>
        </p>
      </footer>
    </>
  );
}
