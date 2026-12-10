'use client';

import type { SessionDto } from '@dahqaan/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ErrorText, Panel } from '@/components/ui';
import { send } from '@/lib/client-api';

type Row = SessionDto & { lastSeen: string; created: string };

/** A rough, readable device name from the user agent; the full string is kept for the curious. */
const deviceName = (ua: string): string => {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'unknown device';
  return `${browser} on ${os}`;
};

export function SessionsList({ sessions, csrfToken }: { sessions: Row[]; csrfToken: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const others = sessions.filter((s) => !s.current).length;

  async function run(call: () => ReturnType<typeof send>) {
    setBusy(true);
    setError(null);
    const res = await call();
    if (res.ok) router.refresh();
    else setError(res.message);
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <ErrorText>{error}</ErrorText>}
      <ul className="flex flex-col gap-3">
        {sessions.map((s) => (
          <li key={s.id}>
            <Panel className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold" title={s.userAgent}>
                  {deviceName(s.userAgent)}
                  {s.current ? ' (this browser)' : ''}
                </p>
                <p className="text-sm text-muted">
                  Last active {s.lastSeen}. Signed in {s.created}.
                </p>
              </div>
              {!s.current && (
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => run(() => send('DELETE', `/sessions/${s.id}`, csrfToken))}
                >
                  End session
                </Button>
              )}
            </Panel>
          </li>
        ))}
      </ul>
      {others > 0 && (
        <div>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (confirm(`Sign out ${others} other session${others === 1 ? '' : 's'}?`))
                void run(() => send('POST', '/sessions/revoke-others', csrfToken));
            }}
          >
            Sign out all other sessions
          </Button>
        </div>
      )}
    </div>
  );
}
