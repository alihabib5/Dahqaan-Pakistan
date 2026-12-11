'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { send } from '@/lib/client';
import { type Role, ROLE_LABELS, ROLES } from '@/lib/shared/schemas';

export function UserRow({
  email,
  role,
  approved,
  self,
}: {
  email: string;
  role: Role;
  approved: boolean;
  self: boolean;
}) {
  const router = useRouter();
  const [r, setR] = useState<Role>(role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [temp, setTemp] = useState('');

  async function reset() {
    if (!confirm(`Give ${email} a one-time password? Their current password stops working.`))
      return;
    setBusy(true);
    const res = await send<{ password: string }>(
      'POST',
      `/api/users/${encodeURIComponent(email)}/password`,
    );
    setBusy(false);
    if (!res.ok) return setError(res.message);
    setError('');
    setTemp(res.data.password);
  }

  async function save(next: { role: Role; approved: boolean }) {
    if (
      !next.approved &&
      !confirm(`Remove access for ${email}? They will see nothing until approved again.`)
    )
      return;
    setBusy(true);
    const res = await send('PUT', `/api/users/${encodeURIComponent(email)}`, next);
    setBusy(false);
    if (!res.ok) return setError(res.message);
    setError('');
    router.refresh();
  }

  if (self) return <p className="text-sm text-muted">Another admin has to change your account.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`role-${email}`}>
        Role for {email}
      </label>
      <select
        id={`role-${email}`}
        value={r}
        onChange={(e) => setR(e.target.value as Role)}
        className="min-h-11 rounded-control border border-rule bg-surface px-2"
      >
        {ROLES.map((x) => (
          <option key={x} value={x}>
            {ROLE_LABELS[x]}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={busy}
        onClick={() => void save({ role: r, approved: true })}
        className="min-h-11 rounded-control bg-primary px-3 font-semibold text-white disabled:opacity-60"
      >
        {approved ? 'Save role' : 'Approve'}
      </button>
      {approved && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void save({ role: r, approved: false })}
          className="min-h-11 rounded-control border border-rule px-3 font-semibold text-danger"
        >
          Remove access
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void reset()}
        className="min-h-11 rounded-control border border-rule px-3 font-semibold text-primary"
      >
        Reset password
      </button>
      {temp && (
        <p role="status" className="w-full rounded-control bg-ground p-3 text-sm">
          One-time password for {email}:{' '}
          <strong className="font-mono text-base select-all">{temp}</strong>
          <br />
          Give it to them privately. It is shown only now; they choose their own at sign-in.
        </p>
      )}
      {error && (
        <p role="alert" className="w-full text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
