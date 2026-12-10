import { can, ProjectDtoSchema, UserDtoSchema } from '@dahqaan/shared';
import { z } from 'zod';
import { ErrorText, Panel } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { requirePortalAccess } from '@/lib/session';
import { UsersAdmin } from './UsersAdmin';

export default async function UsersPage() {
  const me = await requirePortalAccess('/users');
  const actor = { status: me.user.status, grants: me.user.grants };
  if (!can(actor, 'user.manage')) {
    return (
      <Panel>
        <h1 className="text-[1.75rem] font-semibold">Users and roles</h1>
        <p className="mt-2">You do not have access to this page.</p>
      </Panel>
    );
  }
  const [res, projects] = await Promise.all([
    apiGet('/users', z.array(UserDtoSchema)),
    apiGet('/projects', z.array(ProjectDtoSchema)),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] font-semibold">Users and roles</h1>
      {res.ok ? (
        <UsersAdmin
          users={res.data}
          meId={me.user.id}
          csrfToken={me.csrfToken}
          canManageSuper={can(actor, 'user.manageSuper')}
          projects={projects.ok ? projects.data.filter((p) => !p.archivedAt) : []}
        />
      ) : (
        <Panel>
          <ErrorText>
            The list could not be loaded
            {res.error
              ? `: ${res.error.message} (ref ${res.error.requestId})`
              : '. The portal server is not responding; try again in a minute.'}
          </ErrorText>
        </Panel>
      )}
    </div>
  );
}
