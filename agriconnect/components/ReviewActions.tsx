'use client';

import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { inputClass } from './ui';

/** Verify (for Pending) and Void with a reason (for Pending and Verified, or a recorded expense). */
export function ReviewActions({
  url,
  canVerify,
  canVoid,
}: {
  url: string;
  canVerify: boolean;
  canVoid: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voiding, setVoiding] = useState(false);

  async function act(path: string, body?: unknown) {
    setBusy(true);
    const r = await send('POST', `${url}/${path}`, body);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setError('');
    setVoiding(false);
    router.refresh();
  }

  async function voidIt(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    await act('void', { reason: text(new FormData(e.currentTarget), 'reason') });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canVerify && !voiding && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (confirm('Mark this donation as verified? It will count as raised.'))
              void act('verify');
          }}
          className="min-h-11 rounded-control bg-primary px-3 font-semibold text-white disabled:opacity-60"
        >
          Verify
        </button>
      )}
      {canVoid && !voiding && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setVoiding(true)}
          className="min-h-11 rounded-control border border-rule px-3 font-semibold text-danger"
        >
          Void…
        </button>
      )}
      {voiding && (
        <form onSubmit={voidIt} className="flex flex-wrap gap-2">
          <input
            name="reason"
            required
            maxLength={200}
            placeholder="Reason, e.g. bounced"
            aria-label="Reason for voiding"
            className={`${inputClass} w-48`}
            autoFocus
          />
          <button
            disabled={busy}
            className="min-h-11 rounded-control bg-danger px-3 font-semibold text-white disabled:opacity-60"
          >
            Void it
          </button>
          <button
            type="button"
            onClick={() => setVoiding(false)}
            className="min-h-11 px-2 text-muted underline"
          >
            Cancel
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
