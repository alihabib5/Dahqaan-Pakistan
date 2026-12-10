'use client';

import type { ProjectDto } from '@dahqaan/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ErrorText } from '@/components/ui';
import { send } from '@/lib/client-api';

export function ArchiveButton({ project, csrfToken }: { project: ProjectDto; csrfToken: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const archived = Boolean(project.archivedAt);
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button
          variant={archived ? 'secondary' : 'danger'}
          disabled={busy}
          onClick={async () => {
            if (
              !archived &&
              !confirm(
                `Archive ${project.name}? It stays readable but nothing can be changed until it is restored.`,
              )
            )
              return;
            setBusy(true);
            const res = await send(
              'POST',
              `/projects/${project.id}/${archived ? 'restore' : 'archive'}`,
              csrfToken,
              {
                version: project.version,
              },
            );
            if (res.ok) router.refresh();
            else setError(res.message);
            setBusy(false);
          }}
        >
          {archived ? 'Restore project' : 'Archive project'}
        </Button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
