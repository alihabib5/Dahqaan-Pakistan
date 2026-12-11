'use client';

import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { buttonClass, Field, inputClass } from './ui';

/** Email and password: sign in, or create an account that waits for an admin. */
export function PasswordForms({ returnTo }: { returnTo: string }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r =
      mode === 'in'
        ? await send<{ next: string }>('POST', '/api/auth/password', {
            email: text(f, 'email'),
            password: text(f, 'password'),
            returnTo,
          })
        : await send<{ next: string }>('POST', '/api/auth/sign-up', {
            name: text(f, 'name'),
            email: text(f, 'email'),
            password: text(f, 'password'),
          });
    if (r.ok) return window.location.assign(r.data.next);
    setBusy(false);
    setError(r.message);
    setFields(r.fields);
  }

  const tab = (m: 'in' | 'up', label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => {
        setMode(m);
        setError('');
        setFields({});
      }}
      className="min-h-11 flex-1 rounded-control font-semibold text-primary aria-pressed:bg-surface aria-pressed:shadow-panel"
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-control bg-rule/60 p-1">
        {tab('in', 'Sign in')}
        {tab('up', 'Create account')}
      </div>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {mode === 'up' && (
          <Field label="Your name" error={fields.name}>
            <input
              name="name"
              autoComplete="name"
              required
              maxLength={100}
              className={inputClass}
            />
          </Field>
        )}
        <Field label="Email" error={fields.email}>
          <input
            name="email"
            type="email"
            inputMode="email"
            autoComplete={mode === 'in' ? 'username' : 'email'}
            required
            maxLength={200}
            className={inputClass}
          />
        </Field>
        <Field
          label="Password"
          error={fields.password}
          {...(mode === 'up' ? { hint: 'At least 10 characters' } : {})}
        >
          <input
            name="password"
            type="password"
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            required
            minLength={mode === 'up' ? 10 : undefined}
            maxLength={200}
            className={inputClass}
          />
        </Field>
        {mode === 'up' && (
          <p className="text-sm text-muted">
            Your account waits until an admin approves it. Until then you see nothing.
          </p>
        )}
        <div aria-live="polite" className="space-y-2">
          <button className={`${buttonClass} w-full`} disabled={busy}>
            {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
          </button>
          {error && <p className="font-semibold text-danger">{error}</p>}
          {mode === 'in' && (
            <p className="text-sm text-muted">Forgot your password? Ask an admin to reset it.</p>
          )}
        </div>
      </form>
    </div>
  );
}
