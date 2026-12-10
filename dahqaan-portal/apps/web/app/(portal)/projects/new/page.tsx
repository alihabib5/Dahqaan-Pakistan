import { can, SettingsDtoSchema } from '@dahqaan/shared';
import { ProjectForm } from '@/components/ProjectForm';
import { ErrorText, Panel } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { requirePortalAccess } from '@/lib/session';

export default async function NewProjectPage() {
  const me = await requirePortalAccess('/projects/new');
  if (!can({ status: me.user.status, grants: me.user.grants }, 'project.create')) {
    return (
      <Panel>
        <p>Only a Super Admin or Org Admin can create projects.</p>
      </Panel>
    );
  }
  const settings = await apiGet('/settings', SettingsDtoSchema);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] font-semibold">New project</h1>
      {settings.ok ? (
        <ProjectForm modules={settings.data.modules} csrfToken={me.csrfToken} />
      ) : (
        <ErrorText>Settings could not be loaded. Try again in a minute.</ErrorText>
      )}
    </div>
  );
}
