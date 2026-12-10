import { can } from '@dahqaan/shared';
import { ProjectForm } from '@/components/ProjectForm';
import { ProjectHeader } from '@/components/ProjectHeader';
import { ErrorText, Panel } from '@/components/ui';
import { loadProject, projectProblem } from '@/lib/project';
import { requirePortalAccess } from '@/lib/session';
import { ArchiveButton } from './ArchiveButton';

export default async function ProjectSettings({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const me = await requirePortalAccess(`/projects/${projectId}/settings`);
  const { project, settings } = await loadProject(projectId);
  if (!project.ok)
    return (
      <Panel>
        <ErrorText>{projectProblem(project.status)}</ErrorText>
      </Panel>
    );
  const p = project.data;
  const actor = { status: me.user.status, grants: me.user.grants };
  if (!can(actor, 'project.settings.edit', p.id)) {
    return (
      <Panel>
        <ErrorText>You cannot change this project&apos;s settings.</ErrorText>
      </Panel>
    );
  }
  // Modules already on stay listed, so switching one off for the organisation never hides it here.
  const modules = settings.ok ? [...new Set([...settings.data.modules, ...p.modules])] : p.modules;
  return (
    <div className="flex flex-col gap-6">
      <ProjectHeader project={p} current="/settings" canEdit />
      {p.archivedAt ? (
        <Panel>
          <p>Restore this project to edit its settings.</p>
        </Panel>
      ) : (
        <ProjectForm project={p} modules={modules} csrfToken={me.csrfToken} />
      )}
      {can(actor, 'project.archive') && (
        <Panel className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{p.archivedAt ? 'Restore' : 'Archive'}</h2>
          <p className="max-w-prose text-sm">
            Archived projects keep all their records and stay readable. They leave the main list and
            cannot be changed.
          </p>
          <ArchiveButton project={p} csrfToken={me.csrfToken} />
        </Panel>
      )}
    </div>
  );
}
