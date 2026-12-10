'use client';

import {
  isOrgWideRole,
  type ProjectDto,
  ROLE_LABELS,
  ROLES,
  type Role,
  type UserDto,
} from '@dahqaan/shared';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button, ErrorText, Panel } from '@/components/ui';
import { send } from '@/lib/client-api';

const STATUS_LABEL: Record<UserDto['status'], string> = {
  pending: 'Waiting for approval',
  approved: 'Approved',
  suspended: 'Suspended',
};

interface Props {
  users: UserDto[];
  meId: string;
  csrfToken: string;
  canManageSuper: boolean;
  /** Open projects, for project roles. */
  projects: ProjectDto[];
}

export function UsersAdmin({ users, meId, csrfToken, canManageSuper, projects }: Props) {
  const projectName = new Map(projects.map((p) => [p.id, p.name]));
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? users.filter((u) => u.email.includes(q) || u.name.toLowerCase().includes(q)) : users;
  }, [users, query]);

  async function act(key: string, run: () => ReturnType<typeof send>) {
    setBusy(key);
    setError(null);
    const res = await run();
    if (res.ok) router.refresh();
    else setError(res.message);
    setBusy(null);
  }

  const pendingCount = users.filter((u) => u.status === 'pending').length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Search by name or email</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-h-10 w-full rounded-control border border-rule bg-surface px-3 sm:w-80"
          />
        </label>
        <p className="text-sm text-muted" aria-live="polite">
          {pendingCount === 0
            ? 'No accounts waiting for approval.'
            : `${pendingCount} waiting for approval.`}
        </p>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      {shown.length === 0 && (
        <Panel>
          <p>No accounts match “{query}”.</p>
        </Panel>
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((u) => {
          const isSelf = u.id === meId;
          const isSuper = u.grants.some((g) => g.role === 'super_admin');
          const locked = isSelf || (isSuper && !canManageSuper);
          return (
            <li key={u.id}>
              <Panel className="flex flex-col gap-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold break-words">{u.name}</h2>
                    <p className="text-sm break-all text-muted">{u.email}</p>
                  </div>
                  <p
                    className={`text-sm font-semibold ${u.status === 'suspended' ? 'text-danger' : u.status === 'pending' ? 'text-secondary' : ''}`}
                  >
                    {STATUS_LABEL[u.status]}
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold">Roles</h3>
                  {u.grants.length === 0 ? (
                    <p className="text-sm text-muted">No roles. This person can see nothing yet.</p>
                  ) : (
                    <ul className="mt-1 flex flex-wrap gap-2">
                      {u.grants.map((g) => (
                        <li
                          key={g.id}
                          className="flex items-center gap-2 rounded-control border border-rule px-2 py-1 text-sm"
                        >
                          <span>
                            {ROLE_LABELS[g.role]},{' '}
                            {g.projectId
                              ? (projectName.get(g.projectId) ?? 'an archived project')
                              : 'all projects'}
                          </span>
                          {!locked && (
                            <button
                              type="button"
                              className="min-h-8 rounded-control px-2 text-danger underline hover:bg-ground disabled:opacity-50"
                              disabled={busy !== null}
                              aria-label={`Remove ${ROLE_LABELS[g.role]} from ${u.name}`}
                              onClick={() => {
                                if (
                                  confirm(
                                    `Remove the ${ROLE_LABELS[g.role]} role from ${u.name}? They will be signed out.`,
                                  )
                                ) {
                                  void act(`revoke-${g.id}`, () =>
                                    send('DELETE', `/users/${u.id}/roles/${g.id}`, csrfToken),
                                  );
                                }
                              }}
                            >
                              Remove
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {isSelf && (
                  <p className="text-sm text-muted">
                    This is you. Another admin has to change your account.
                  </p>
                )}
                {!isSelf && isSuper && !canManageSuper && (
                  <p className="text-sm text-muted">Only a Super Admin can change a Super Admin.</p>
                )}

                {!locked && (
                  <div className="flex flex-wrap items-end gap-3 border-t border-rule pt-3">
                    {u.status !== 'approved' && (
                      <Button
                        disabled={busy !== null}
                        onClick={() =>
                          act(`approve-${u.id}`, () =>
                            send('PATCH', `/users/${u.id}`, csrfToken, {
                              status: 'approved',
                              version: u.version,
                            }),
                          )
                        }
                      >
                        {u.status === 'pending' ? 'Approve' : 'Reactivate'}
                      </Button>
                    )}
                    {u.status !== 'suspended' && (
                      <Button
                        variant="danger"
                        disabled={busy !== null}
                        onClick={() => {
                          if (
                            confirm(
                              `Suspend ${u.name}? They will be signed out everywhere and cannot sign in until reactivated.`,
                            )
                          ) {
                            void act(`suspend-${u.id}`, () =>
                              send('PATCH', `/users/${u.id}`, csrfToken, {
                                status: 'suspended',
                                version: u.version,
                              }),
                            );
                          }
                        }}
                      >
                        {u.status === 'pending' ? 'Decline' : 'Suspend'}
                      </Button>
                    )}
                    {u.status !== 'suspended' && (
                      <GrantForm
                        disabled={busy !== null}
                        canManageSuper={canManageSuper}
                        projects={projects}
                        onGrant={(role, projectId) =>
                          act(`grant-${u.id}`, () =>
                            send('POST', `/users/${u.id}/roles`, csrfToken, { role, projectId }),
                          )
                        }
                      />
                    )}
                  </div>
                )}
              </Panel>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function GrantForm({
  onGrant,
  disabled,
  canManageSuper,
  projects,
}: {
  onGrant: (role: Role, projectId: string | null) => void;
  disabled: boolean;
  canManageSuper: boolean;
  projects: ProjectDto[];
}) {
  const [role, setRole] = useState<Role>('field_officer');
  const [projectId, setProjectId] = useState('');
  const needsProject = !isOrgWideRole(role);
  const roles = ROLES.filter((r) => r !== 'super_admin' || canManageSuper);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onGrant(role, needsProject ? projectId : null);
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Give role</span>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
          className="min-h-10 rounded-control border border-rule bg-surface px-2"
        >
          {roles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </label>
      {needsProject && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Project</span>
          <select
            required
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="min-h-10 w-64 rounded-control border border-rule bg-surface px-2"
          >
            <option value="">Choose a project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button
        type="submit"
        variant="secondary"
        disabled={disabled || (needsProject && projectId === '')}
      >
        Add role
      </Button>
    </form>
  );
}
