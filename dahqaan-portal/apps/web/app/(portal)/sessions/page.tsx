import { SessionDtoSchema } from '@dahqaan/shared';
import { z } from 'zod';
import { ErrorText, Panel } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { formatDateTime, getBrand } from '@/lib/brand';
import { requirePortalAccess } from '@/lib/session';
import { SessionsList } from './SessionsList';

export default async function SessionsPage() {
  const me = await requirePortalAccess('/sessions');
  const [res, brand] = await Promise.all([
    apiGet('/sessions', z.array(SessionDtoSchema)),
    getBrand(),
  ]);
  const timeZone = brand?.timeZone ?? 'UTC';
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] font-semibold">Your sessions</h1>
      <p className="max-w-prose">
        Every browser where you are signed in. If you see one you do not recognise, end it and tell
        an admin.
      </p>
      {res.ok ? (
        <SessionsList
          csrfToken={me.csrfToken}
          sessions={res.data.map((s) => ({
            ...s,
            lastSeen: formatDateTime(s.lastSeenAt, timeZone),
            created: formatDateTime(s.createdAt, timeZone),
          }))}
        />
      ) : (
        <Panel>
          <ErrorText>Sessions could not be loaded. Try again in a minute.</ErrorText>
        </Panel>
      )}
    </div>
  );
}
