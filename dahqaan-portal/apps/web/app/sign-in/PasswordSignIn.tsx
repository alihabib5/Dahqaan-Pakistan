'use client';

import { SignInResultDtoSchema } from '@dahqaan/shared';
import { type SyntheticEvent, useState } from 'react';
import { Field, formText } from '@/components/fields';
import { Button, ErrorText } from '@/components/ui';
import { postPublic } from '@/lib/client-api';

export function PasswordSignIn({ returnTo }: { returnTo: string | undefined }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const res = await postPublic('/auth/password/sign-in', {
      email: formText(form, 'email'),
      password: formText(form, 'password'),
      ...(returnTo ? { returnTo } : {}),
    });
    if (res.ok) {
      const parsed = SignInResultDtoSchema.safeParse(res.data);
      // A full page load, so the server renders the portal with the new session cookie.
      window.location.assign(parsed.success ? parsed.data.next : '/');
      return;
    }
    setError(res.message);
    setBusy(false);
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-3">
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
