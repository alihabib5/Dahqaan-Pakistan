import { AuditPageDtoSchema, can, SettingsDtoSchema } from '@dahqaan/shared';
import Link from 'next/link';
import { Button, ErrorText, Panel } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { requirePortalAccess } from '@/lib/session';

type Filters = { action?: string; from?: string; to?: string; before?: string };
const input = 'min-h-10 rounded-control border border-rule bg-surface px-3';

export default async function AuditPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const me = await requirePortalAccess('/audit');
  if (!can({ status: me.user.status, grants: me.user.grants }, 'audit.view')) {
    return (
      <Panel>
        <p>You do not have access to the audit log.</p>
      </Panel>
    );
  }
  const f = await searchParams;
  const query = new URLSearchParams(
    Object.entries({ action: f.action, from: f.from, to: f.to, before: f.before }).filter(
      (e): e is [string, string] => Boolean(e[1]),
    ),
  );
  const [res, settings] = await Promise.all([
    apiGet(`/audit?${query.toString()}`, AuditPageDtoSchema),
    apiGet('/settings', SettingsDtoSchema),
  ]);
  const timeZone = settings.ok ? settings.data.brand.timeZone : 'Asia/Karachi';
  const when = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', { timeZone, dateStyle: 'medium', timeStyle: 'short' });
  const older = new URLSearchParams(query);
  if (res.ok && res.data.nextCursor) older.set('before', res.data.nextCursor);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] font-semibold">Audit log</h1>
      <p className="max-w-prose text-sm text-muted">
        Every sign-in, permission change and project change, newest first. Entries can never be
        edited or removed.
      </p>
      <form className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Action</span>
          <input
            name="action"
            defaultValue={f.action}
            placeholder="e.g. project.created"
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">From</span>
          <input type="date" name="from" defaultValue={f.from} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">To</span>
          <input type="date" name="to" defaultValue={f.to} className={input} />
        </label>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {query.size > 0 && (
          <Link href="/audit" className="min-h-10 content-center text-sm text-primary underline">
            Clear
          </Link>
        )}
      </form>
      {!res.ok ? (
        <ErrorText>
          The audit log could not be loaded
          {res.error ? `: ${res.error.message}` : '. Try again in a minute.'}
        </ErrorText>
      ) : res.data.entries.length === 0 ? (
        <Panel>
          <p>No entries match.</p>
        </Panel>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-rule bg-surface">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Audit entries, newest first</caption>
            <thead className="border-b border-rule">
              <tr>
                <th scope="col" className="px-4 py-3">
                  When
                </th>
                <th scope="col" className="px-4 py-3">
                  Who
                </th>
                <th scope="col" className="px-4 py-3">
                  Action
                </th>
                <th scope="col" className="px-4 py-3">
                  Details
                </th>
              </tr>
            </thead>
            <tbody>
              {res.data.entries.map((e) => (
                <tr key={e.id} className="border-b border-rule last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{when(e.at)}</td>
                  <td className="px-4 py-3">
                    {e.actorName ?? (e.actorUserId ? 'Removed account' : 'System')}
                  </td>
                  <td className="px-4 py-3 font-mono text-[0.8125rem]">{e.action}</td>
                  <td className="px-4 py-3 text-muted">
                    {Object.entries(e.details)
                      .map(([k, v]) => `${k}: ${String(v)}`)
                      .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {res.ok && res.data.nextCursor && (
        <Link href={`/audit?${older.toString()}`} className="text-sm text-primary underline">
          Older entries
        </Link>
      )}
    </div>
  );
}
