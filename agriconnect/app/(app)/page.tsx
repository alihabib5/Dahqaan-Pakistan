import type { Metadata } from 'next';
import {
  Bar,
  Callout,
  Empty,
  PageHead,
  Panel,
  quietButtonClass,
  Stat,
  StatStrip,
} from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';
import { can } from '@/lib/shared/access';
import { buildReport, MONTH } from '@/lib/server/reports';
import { count, monthOf, rupees } from '@/lib/shared/money';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const who = await requirePage('dashboard.view');
  const raw = (await searchParams).month ?? '';
  const month = MONTH.test(raw) ? raw : null;
  const wb = workbook();
  const [donations, expenses, settings] = await Promise.all([
    wb.donations(),
    wb.expenses(),
    wb.settings(),
  ]);
  const r = buildReport({ donations, expenses, settings }, month, who.email, new Date());
  const t = r.totals;
  const months = [...new Set([...donations, ...expenses].map((x) => monthOf(x.date)))]
    .sort()
    .reverse();
  const q = month ? `&month=${month}` : '';
  const maxCat = Math.max(1, ...r.byCategory.map((c) => c.amount));

  return (
    <>
      <PageHead
        title="Dashboard"
        lede="Raised counts verified donations only. Amounts in whole rupees."
        action={
          <form className="flex items-end gap-2" method="get">
            <label className="grid gap-1 text-sm font-semibold">
              Period
              <select
                name="month"
                defaultValue={month ?? ''}
                className="min-h-11 rounded-control border border-rule bg-surface px-3"
              >
                <option value="">All time</option>
                {months.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <button className={quietButtonClass}>Show</button>
          </form>
        }
      />

      <StatStrip>
        <Stat
          strong
          label="Raised"
          value={rupees(t.raised)}
          note={count(t.donations, 'verified donation')}
        />
        <Stat label="Spent" value={rupees(t.spent)} note={count(t.expenses, 'expense')} />
        <Stat
          label="Balance"
          value={rupees(t.balance)}
          note={t.balance < 0 ? 'More spent than raised' : 'Raised minus spent'}
        />
        <Stat
          label="Goal"
          value={t.goal === null ? (month ? 'Whole campaign' : 'Not set yet') : rupees(t.goal)}
          note={
            t.percent === null
              ? month
                ? 'Shown for all time only'
                : 'An admin can set it in Settings'
              : `${String(t.percent)}% reached, ${rupees(t.remaining ?? 0)} to go`
          }
        >
          {t.goal !== null && t.percent !== null && (
            <div className="mt-3">
              <Bar tall percent={t.percent} label={`${String(t.percent)}% of the goal raised`} />
            </div>
          )}
        </Stat>
      </StatStrip>
      {t.pending > 0 && (
        <Callout>{rupees(t.pending)} is waiting to be verified and is not counted yet.</Callout>
      )}

      {can(who, 'reports.view') && (
        <Panel
          title="Download a report"
          actions={
            <p className="text-sm text-muted">
              {r.stamp.period}; stamped with your name and the time
            </p>
          }
        >
          <div className="flex flex-wrap gap-2">
            <a className={quietButtonClass} href={`/api/export?format=pdf${q}`}>
              PDF
            </a>
            <a className={quietButtonClass} href={`/api/export?format=xlsx${q}`}>
              Excel (XLSX)
            </a>
            <a className={quietButtonClass} href={`/api/export?format=csv${q}`}>
              CSV
            </a>
          </div>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Spending by category">
          {r.byCategory.length === 0 ? (
            <Empty>No spending recorded for this period.</Empty>
          ) : (
            <ul className="space-y-3">
              {r.byCategory.map((c) => (
                <li key={c.category}>
                  <div className="flex justify-between gap-2">
                    <span>{c.category}</span>
                    <span className="font-semibold">{rupees(c.amount)}</span>
                  </div>
                  <div className="mt-1">
                    <Bar percent={(c.amount / maxCat) * 100} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="By month">
          {r.byMonth.length === 0 ? (
            <Empty>Nothing recorded yet. Add a donation or an expense to start.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-sm text-muted">
                  <tr>
                    <th className="py-2 pr-3">Month</th>
                    <th className="pr-3 text-right">Raised</th>
                    <th className="pr-3 text-right">Spent</th>
                    <th className="text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {r.byMonth.map((m) => (
                    <tr key={m.month} className="border-t border-rule">
                      <td className="py-2 pr-3">{m.month}</td>
                      <td className="pr-3 text-right">{rupees(m.raised)}</td>
                      <td className="pr-3 text-right">{rupees(m.spent)}</td>
                      <td className="text-right font-semibold">{rupees(m.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
