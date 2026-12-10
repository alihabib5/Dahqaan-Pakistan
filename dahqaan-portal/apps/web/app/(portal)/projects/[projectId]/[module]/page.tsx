import { can, ModuleKeySchema } from '@dahqaan/shared';
import { notFound } from 'next/navigation';
import { ProjectHeader } from '@/components/ProjectHeader';
import { ErrorText, Panel } from '@/components/ui';
import { MODULES } from '@/lib/labels';
import { loadProject, projectProblem } from '@/lib/project';
import { requirePortalAccess } from '@/lib/session';

/** One page per module; each is filled in by the phase that builds it. */
export default async function ModulePage({
  params,
}: {
  params: Promise<{ projectId: string; module: string }>;
}) {
  const { projectId, module } = await params;
  const key = ModuleKeySchema.safeParse(module);
  if (!key.success) notFound();
  const me = await requirePortalAccess(`/projects/${projectId}/${module}`);
  const { project } = await loadProject(projectId);
  if (!project.ok)
    return (
      <Panel>
        <ErrorText>{projectProblem(project.status)}</ErrorText>
      </Panel>
    );
  const p = project.data;
  if (!p.modules.includes(key.data)) notFound();
  const info = MODULES[key.data];
  return (
    <div className="flex flex-col gap-6">
      <ProjectHeader
        project={p}
        current={`/${key.data}`}
        canEdit={can(
          { status: me.user.status, grants: me.user.grants },
          'project.settings.edit',
          p.id,
        )}
      />
      <Panel>
        <h2 className="text-lg font-semibold">{info.label}</h2>
        <p className="mt-2 max-w-prose">
          This page is being built and arrives in Phase {info.phase}.
        </p>
      </Panel>
    </div>
  );
}
