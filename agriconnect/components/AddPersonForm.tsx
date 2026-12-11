'use client';

import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { ROLE_LABELS, ROLES } from '@/lib/shared/schemas';
import { buttonClass, Field, inputClass } from './ui';

export function AddPersonForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    const email = text(f, 'email').trim();
    const r = await send('POST', '/api/users', {
      email,
      name: text(f, 'name'),
      role: text(f, 'role'),
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      setFields(r.fields);
      setDone('');
      return;
    }
    setError('');
    setFields({});
    setDone(`${email} added. They get access the first time they sign in with Google.`);
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1" noValidate>
      <Field label="Google email" error={fields.email}>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          maxLength={200}
          className={inputClass}
        />
      </Field>
      <Field label="Name (optional)" error={fields.name}>
        <input name="name" maxLength={100} className={inputClass} />
      </Field>
      <Field label="Role" error={fields.role}>
        <select name="role" defaultValue="viewer" className={inputClass}>
          {ROLES.map((x) => (
            <option key={x} value={x}>
              {ROLE_LABELS[x]}
            </option>
          ))}
        </select>
      </Field>
      <div
        className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-1"
        aria-live="polite"
      >
        <button className={`${buttonClass} max-sm:w-full lg:w-full`} disabled={busy}>
          {busy ? 'Adding…' : 'Add person'}
        </button>
        {error && <p className="font-semibold text-danger">{error}</p>}
        {done && <p className="font-semibold text-primary">{done}</p>}
      </div>
    </form>
  );
}
