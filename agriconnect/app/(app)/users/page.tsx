import type { Metadata } from 'next';
import { AddPersonForm } from '@/components/AddPersonForm';
import { FormPanel } from '@/components/FormPanel';
import { UserRow } from '@/components/UserRow';
import { Empty, PageHead, Panel } from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';
import { ROLE_LABELS, ROLE_NOTES, ROLES } from '@/lib/shared/schemas';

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
              {u.approved ? ROLE_LABELS[u.role] : 'Waiting'},{' '}
              {u.lastSignIn ? `last signed in ${u.lastSignIn}` : 'not signed in yet'}
              {u.passwordHash && (
                <>
                  <br />
                  {u.approved
                    ? 'Can also sign in with a password'
                    : 'Created with a password: the email is not checked, so approve only people you know'}
                </>
              )}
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
        lede="Add someone by their Google email, or approve people who signed in on their own."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="lg:col-start-2 lg:row-start-1">
          <div className="space-y-6 lg:sticky lg:top-24">
            <FormPanel title="Add a person" startOpen={false}>
              <AddPersonForm />
            </FormPanel>
            <Panel title="What each role can do">
              <dl className="space-y-3">
                {ROLES.map((r) => (
                  <div key={r}>
                    <dt className="font-semibold">{ROLE_LABELS[r]}</dt>
                    <dd className="text-sm text-muted">{ROLE_NOTES[r]}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          </div>
        </div>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <Panel title={`Waiting for approval (${String(waiting.length)})`}>
            {waiting.length ? list(waiting) : <Empty>Nobody is waiting.</Empty>}
          </Panel>
          <Panel title={`With access (${String(active.length)})`}>{list(active)}</Panel>
        </div>
      </div>
    </>
  );
}
