'use client';

import { useState } from 'react';
import { send } from '@/lib/client-api';
import { Button, ErrorText } from './ui';

export function SignOutButton({
  csrfToken,
  variant = 'secondary',
}: {
  csrfToken: string;
  variant?: 'onPrimary' | 'secondary';
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant={variant}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await send('POST', '/auth/logout', csrfToken);
          if (res.ok) window.location.assign('/sign-in');
          else {
            setError(res.message);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Signing out…' : 'Sign out'}
      </Button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
