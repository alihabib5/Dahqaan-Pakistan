'use client';

import { type ModuleKey, PROJECT_TYPES, type ProjectDto } from '@dahqaan/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formText } from '@/components/fields';
import { Button, ErrorText } from '@/components/ui';
import { send } from '@/lib/client-api';
import { MODULES, STATUS_LABELS, TYPE_LABELS } from '@/lib/labels';

const input = 'min-h-11 w-full rounded-control border border-rule bg-surface px-3 text-base';

/** Create or edit a project. The server re-checks everything; this only shapes the request. */
export function ProjectForm({
  project,
  modules,
  csrfToken,
}: {
  project?: ProjectDto;
  /** Modules the organisation has switched on, plus any this project already uses. */
  modules: ModuleKey[];
  csrfToken: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    const goal = formText(form, 'goal').replace(/[,\s]/g, '');
    const body = {
      name: formText(form, 'name'),
      type: formText(form, 'type'),
      status: formText(form, 'status') || null,
      // Sent as typed; the server refuses fractions rather than rounding money silently.
      goal: goal === '' ? null : Number(goal),
      start: formText(form, 'start') || null,
      end: formText(form, 'end') || null,
      modules: form.getAll('modules').filter((m) => typeof m === 'string'),
    };
    const res = project
      ? await send('PATCH', `/projects/${project.id}`, csrfToken, {
          ...body,
          version: project.version,
        })
      : await send('POST', '/projects', csrfToken, body);
    if (!res.ok) {
      setError(res.message);
      setBusy(false);
      return;
    }
    const saved = res.data as ProjectDto;
    router.push(`/projects/${saved.id}`);
    router.refresh();
  }

  return (
    <form
      // onSubmit, not action: a form action clears the fields, losing what was typed when the server refuses it.
      onSubmit={(e) => {
        e.preventDefault();
        void submit(new FormData(e.currentTarget));
      }}
      className="flex max-w-2xl flex-col gap-5"
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Name</span>
        <input
          name="name"
          required
          maxLength={100}
          defaultValue={project?.name}
          className={input}
        />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Type</span>
          <select name="type" defaultValue={project?.type ?? 'programme'} className={input}>
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Status</span>
          <select name="status" defaultValue={project?.status ?? ''} className={input}>
            <option value="">Not set yet</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Funding goal in whole rupees (optional)</span>
        <input
          name="goal"
          inputMode="numeric"
          defaultValue={project?.goal ?? ''}
          className={`${input} tabular-nums sm:w-64`}
        />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Start date (optional)</span>
          <input type="date" name="start" defaultValue={project?.start ?? ''} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">End date (optional)</span>
          <input type="date" name="end" defaultValue={project?.end ?? ''} className={input} />
        </label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">Modules (the tabs this project shows)</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {modules.map((m) => (
            <label
              key={m}
              className="flex min-h-11 items-center gap-3 rounded-control border border-rule px-3"
            >
              <input
                type="checkbox"
                name="modules"
                value={m}
                defaultChecked={project ? project.modules.includes(m) : m === 'funding'}
                className="size-5 accent-primary"
              />
              {MODULES[m].label}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <ErrorText>{error}</ErrorText>}
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : project ? 'Save changes' : 'Create project'}
        </Button>
      </div>
    </form>
  );
}
