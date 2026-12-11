import type { Metadata } from 'next';
import { Empty, ledger, PageHead, Panel } from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';

export const metadata: Metadata = { title: 'Audit log' };

export default async function AuditPage() {
  await requirePage('audit.view');
  const entries = await workbook().auditLog();
  return (
    <>
      <PageHead
        title="Audit log"
        lede="Every sign-in, money change, receipt, person and setting change, newest first. Nobody can edit or delete it from the app."
      />
      <Panel title={`Latest ${String(entries.length)} entries`}>
        {entries.length === 0 ? (
          <Empty>Nothing recorded yet.</Empty>
        ) : (
          <table className={ledger.table}>
            <thead className={ledger.head}>
              <tr>
                <th className={ledger.th}>Time</th>
                <th className={ledger.th}>Who</th>
                <th className={ledger.th}>What</th>
                <th className={ledger.th}>Details</th>
              </tr>
            </thead>
            <tbody className={ledger.body}>
              {entries.map((e) => (
                <tr key={e.row} className={ledger.row}>
                  <td data-label="Time" className={`${ledger.cell} whitespace-nowrap tabular-nums`}>
                    {e.time}
                  </td>
                  <td data-label="Who" className={`${ledger.cell} [overflow-wrap:anywhere]`}>
                    {e.who}
                  </td>
                  <td data-label="What" className={`${ledger.cell} ${ledger.wide}`}>
                    <span className="block font-semibold">{e.action}</span>
                    <span className="block text-sm text-muted [overflow-wrap:anywhere]">
                      {e.record}
                    </span>
                  </td>
                  <td data-label="Details" className={`${ledger.cell} ${ledger.wide}`}>
                    {e.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
