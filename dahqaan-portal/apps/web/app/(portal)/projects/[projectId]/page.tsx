import { can } from '@dahqaan/shared';
import { ProjectHeader } from '@/components/ProjectHeader';
import { ErrorText, Panel } from '@/components/ui';
import { formatDate, formatMoney, STATUS_LABELS, TYPE_LABELS } from '@/lib/labels';
import { loadProject, projectProblem } from '@/lib/project';
import { requirePortalAccess } from '@/lib/session';

export default async function ProjectOverview({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const me = await requirePortalAccess(`/projects/${projectId}`);
  const { project, settings } = await loadProject(projectId);
  if (!project.ok)
    return (
      <Panel>
        <ErrorText>{projectProblem(project.status)}</ErrorText>
      </Panel>
    );
  const p = project.data;
  const prefix = settings.ok ? settings.data.currency.prefix : '';
  const canEdit = can(
    { status: me.user.status, grants: me.user.grants },
    'project.settings.edit',
    p.id,
  );
  const facts: [string, string][] = [
    ['Type', TYPE_LABELS[p.type]],
    ['Status', p.status ? STATUS_LABELS[p.status] : 'Not set yet'],
    ['Funding goal', p.goal === null ? 'Not set yet' : formatMoney(p.goal, prefix)],
    ['Start', p.start ? formatDate(p.start) : 'Not set yet'],
    ['End', p.end ? formatDate(p.end) : 'Not set yet'],
  ];
  return (
    <div className="flex flex-col gap-6">
      <ProjectHeader project={p} current="" canEdit={canEdit} />
      <Panel>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel>
        <h2 className="text-lg font-semibold">Figures</h2>
        <p className="mt-2 max-w-prose">
          Money raised, spending and progress will show here once donations and expenses can be
          recorded (Phase 4).
        </p>
      </Panel>
    </div>
  );
}
