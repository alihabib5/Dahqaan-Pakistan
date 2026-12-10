import type { ProjectDto } from '@dahqaan/shared';
import Link from 'next/link';
import { MODULES } from '@/lib/labels';

/** Every project renders from this one template: name, then a tab per enabled module. */
export function ProjectHeader({
  project,
  current,
  canEdit,
}: {
  project: ProjectDto;
  current: string;
  canEdit: boolean;
}) {
  const tabs = [
    { href: '', label: 'Overview' },
    ...project.modules.map((m) => ({ href: `/${m}`, label: MODULES[m].label })),
    ...(canEdit ? [{ href: '/settings', label: 'Settings' }] : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/projects" className="text-sm text-primary underline">
          All projects
        </Link>
        <h1 className="mt-1 text-[1.75rem] font-semibold break-words">{project.name}</h1>
        {project.archivedAt && (
          <p className="mt-1 text-sm font-semibold text-secondary">
            Archived. Nothing can be changed until it is restored.
          </p>
        )}
      </div>
      <nav aria-label="Project sections" className="-mx-5 overflow-x-auto px-5">
        <ul className="flex gap-1 border-b border-rule">
          {tabs.map((t) => {
            const active = t.href === current;
            return (
              <li key={t.href}>
                <Link
                  href={`/projects/${project.id}${t.href}`}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 items-center px-3 text-[0.9375rem] whitespace-nowrap ${active ? 'border-b-2 border-primary font-semibold text-primary' : 'text-ink hover:text-primary'}`}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
