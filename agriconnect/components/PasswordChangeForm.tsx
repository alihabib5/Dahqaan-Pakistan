'use client';

import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { buttonClass, Field, inputClass } from './ui';

export function PasswordChangeForm({ hasPassword, next }: { hasPassword: boolean; next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (text(f, 'next') !== text(f, 'again')) {
      setFields({ again: 'The two new passwords are different' });
      return;
    }
    setBusy(true);
    const r = await send('POST', '/api/account/password', {
      current: text(f, 'current'),
      next: text(f, 'next'),
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      setFields(r.fields);
      return;
    }
    form.reset();
    setError('');
    setFields({});
    setDone(true);
    if (next) window.location.assign(next);
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {hasPassword && (
        <Field label="Current password" error={fields.current}>
          <input
            name="current"
            type="password"
            autoComplete="current-password"
            required
            maxLength={200}
            className={inputClass}
          />
        </Field>
      )}
      <Field label="New password" error={fields.next} hint="At least 10 characters">
        <input
          name="next"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={200}
          className={inputClass}
        />
      </Field>
      <Field label="New password again" error={fields.again}>
        <input
          name="again"
          type="password"
          autoComplete="new-password"
          required
          maxLength={200}
          className={inputClass}
        />
      </Field>
      <div aria-live="polite" className="space-y-2">
        <button className={`${buttonClass} w-full`} disabled={busy}>
          {busy ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}
        </button>
        {error && <p className="font-semibold text-danger">{error}</p>}
        {done && <p className="font-semibold text-primary">Saved.</p>}
      </div>
    </form>
  );
}
