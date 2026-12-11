import type { Metadata } from 'next';
import { UserRow } from '@/components/UserRow';
import { Empty, PageHead, Panel } from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';
import { ROLE_LABELS } from '@/lib/shared/schemas';

export const metadata: Metadata = { title: 'People' };

export default async function UsersPage() {
  const who = await requirePage('users.manage');
  const users = await workbook().users(true);
  const waiting = users.filter((u) => !u.approved);
  const active = users.filter((u) => u.approved);
  const list = (xs: typeof users) => (
    <ul className="divide-y divide-rule">
      {xs.map((u) => (
        <li key={u.email} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <p className="font-semibold">{u.name || u.email}</p>
            <p className="text-sm text-muted">
              {u.email}
              <br />
              {u.approved ? ROLE_LABELS[u.role] : 'Waiting'}, last signed in{' '}
              {u.lastSignIn || 'never'}
            </p>
          </div>
          <UserRow
            email={u.email}
            role={u.role}
            approved={u.approved}
            self={u.email === who.email}
          />
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <PageHead
        title="People"
        lede="Anyone can sign in with Google, but sees nothing until an admin approves them. Admin: everything. Finance: record and review money. Viewer: dashboard and reports."
      />
      <Panel title={`Waiting for approval (${String(waiting.length)})`}>
        {waiting.length ? list(waiting) : <Empty>Nobody is waiting.</Empty>}
      </Panel>
      <Panel title={`With access (${String(active.length)})`}>{list(active)}</Panel>
    </>
  );
}
