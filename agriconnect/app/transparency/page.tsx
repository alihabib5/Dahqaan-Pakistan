import type { Metadata } from 'next';
import { Bar, Empty, Logo, Panel, Stat } from '@/components/ui';
import { workbook } from '@/lib/server/app';
import { count, maskTransactionId, rupees, spentByCategory, totals } from '@/lib/shared/money';

export const metadata: Metadata = {
  title: 'Where the money goes',
  robots: { index: true, follow: true },
};
export const dynamic = 'force-dynamic';

/** Public: verified totals only. An explicit allow-list: no names, contacts, notes or who entered what. */
export default async function Transparency() {
  let data;
  try {
    const wb = workbook();
    const [donations, expenses, settings] = await Promise.all([
      wb.donations(),
      wb.expenses(),
      wb.settings(),
    ]);
    data = {
      t: totals(donations, expenses, settings.goal),
      byCategory: spentByCategory(expenses),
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
    data = null;
  }
  return (
    <main id="main" className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
      <header className="space-y-3">
        <Logo />
        <h1 className="text-3xl font-semibold sm:text-4xl">
          AgriConnect: where the money comes from and where it goes
        </h1>
        <p className="max-w-2xl">
          AgriConnect is Dahqaan Pakistan&apos;s planned link between small-scale farmers and city
          customers. Every rupee raised and spent is recorded here. Only donations our finance team
          has checked are counted.
        </p>
      </header>
      {!data ? (
        <Empty>The figures cannot be loaded right now. Please try again in a few minutes.</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat
              strong
              label="Raised (verified)"
              value={rupees(data.t.raised)}
              note={`from ${count(data.t.donations, 'donation')}`}
            />
            <Stat label="Spent" value={rupees(data.t.spent)} />
            <Stat label="Balance" value={rupees(data.t.balance)} />
          </div>
          {data.t.goal !== null && data.t.percent !== null && (
            <Panel title={`Goal: ${rupees(data.t.goal)}`}>
              <Bar
                tall
                percent={data.t.percent}
                label={`${String(data.t.percent)}% of the goal raised`}
              />
              <p className="mt-2">
                {data.t.percent}% raised, {rupees(data.t.remaining ?? 0)} to go
              </p>
            </Panel>
          )}
          <Panel title="Spending by category">
            {data.byCategory.length === 0 ? (
              <Empty>No spending yet.</Empty>
            ) : (
              <table className="w-full text-left">
                <tbody>
                  {data.byCategory.map((c) => (
                    <tr key={c.category} className="border-t border-rule">
                      <td className="py-2">{c.category}</td>
                      <td className="text-right font-semibold">{rupees(c.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
          <Panel title="Latest verified donations">
            {data.recent.length === 0 ? (
              <Empty>No verified donations yet.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="text-sm text-muted">
                    <tr>
                      <th className="py-2 pr-3">Date</th>
                      <th className="pr-3">Method</th>
                      <th className="pr-3">Reference</th>
                      <th className="text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((d) => (
                      <tr key={d.id} className="border-t border-rule">
                        <td className="py-2 pr-3">{d.date}</td>
                        <td className="pr-3">{d.method}</td>
                        <td className="pr-3 font-mono text-sm">{d.ref}</td>
                        <td className="text-right font-semibold">{rupees(d.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-sm text-muted">
              Donor names are never shown here. References show only the last 4 characters.
            </p>
          </Panel>
        </>
      )}
      <footer className="space-y-1 text-sm text-muted">
        <p>
          Run by Dahqaan Pakistan with small-scale farmers. Figures update as they are recorded.
        </p>
        <p className="flex flex-wrap gap-x-5">
          <a className="underline underline-offset-4" href="/privacy">
            Privacy policy
          </a>
          <a className="underline underline-offset-4" href="/terms">
            Terms of use
          </a>
        </p>
      </footer>
    </main>
  );
}
