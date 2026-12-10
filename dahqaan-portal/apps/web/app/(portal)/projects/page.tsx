import { can, ProjectDtoSchema, SettingsDtoSchema } from '@dahqaan/shared';
import Link from 'next/link';
import { z } from 'zod';
import { buttonLinkClass, ErrorText, Panel } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { formatMoney, STATUS_LABELS, TYPE_LABELS } from '@/lib/labels';
import { requirePortalAccess } from '@/lib/session';

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const me = await requirePortalAccess('/projects');
  const showArchived = (await searchParams).archived === '1';
  const [res, settings] = await Promise.all([
    apiGet('/projects', z.array(ProjectDtoSchema)),
    apiGet('/settings', SettingsDtoSchema),
  ]);
  const prefix = settings.ok ? settings.data.currency.prefix : '';
  const canCreate = can({ status: me.user.status, grants: me.user.grants }, 'project.create');

  const all = res.ok ? res.data : [];
  const shown = all.filter((p) => Boolean(p.archivedAt) === showArchived);
  const archivedCount = all.filter((p) => p.archivedAt).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.75rem] font-semibold">
          {showArchived ? 'Archived projects' : 'Projects'}
        </h1>
        {canCreate && !showArchived && (
          <Link href="/projects/new" className={buttonLinkClass}>
            New project
          </Link>
        )}
      </div>
      {!res.ok && (
        <Panel>
          <ErrorText>
            Projects could not be loaded
            {res.error
              ? `: ${res.error.message} (ref ${res.error.requestId})`
              : '. Try again in a minute.'}
          </ErrorText>
        </Panel>
      )}
      {res.ok && shown.length === 0 && (
        <Panel>
          <p>
            {showArchived
              ? 'No archived projects.'
              : me.user.grants.length === 0
                ? 'You have no role yet, so no projects are shown. An admin can give you one.'
                : 'No projects yet.'}
          </p>
        </Panel>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {shown.map((p) => (
          <li key={p.id}>
            <Link
              href={`/projects/${p.id}`}
              className="flex h-full flex-col gap-2 rounded-panel border border-rule bg-surface p-5 transition-colors duration-150 hover:border-primary"
            >
              <span className="text-lg font-semibold text-primary">{p.name}</span>
              <span className="text-sm text-muted">
                {TYPE_LABELS[p.type]} · {p.status ? STATUS_LABELS[p.status] : 'Status not set'}
              </span>
              <span className="text-sm tabular-nums">
                {p.goal === null ? 'No funding goal set' : `Goal ${formatMoney(p.goal, prefix)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {(showArchived || archivedCount > 0) && (
        <Link
          href={showArchived ? '/projects' : '/projects?archived=1'}
          className="text-sm text-primary underline"
        >
          {showArchived ? 'Back to open projects' : `Show archived projects (${archivedCount})`}
        </Link>
      )}
    </div>
  );
}
