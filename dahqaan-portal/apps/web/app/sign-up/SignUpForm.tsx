'use client';

import { type SyntheticEvent, useState } from 'react';
import { Field, formText } from '@/components/fields';
import { Button, ErrorText } from '@/components/ui';
import { postPublic } from '@/lib/client-api';

export function SignUpForm() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = formText(form, 'password');
    if (password !== formText(form, 'confirm')) {
      setError('The two passwords are not the same.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await postPublic('/auth/password/sign-up', {
      name: formText(form, 'name'),
      email: formText(form, 'email'),
      password,
    });
    setBusy(false);
    if (!res.ok) return setError(res.message);
    const message = (res.data as { message?: unknown } | null)?.message;
    setDone(typeof message === 'string' ? message : 'Your request is waiting for approval.');
  }

  if (done) return <p role="status">{done}</p>;

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3">
      <Field label="Your name" name="name" autoComplete="name" required maxLength={100} />
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field
        label="Password (at least 12 characters)"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        maxLength={128}
      />
      <Field
        label="Type the password again"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
      />
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" disabled={busy}>
        {busy ? 'Sending…' : 'Create account'}
      </Button>
    </form>
  );
}
