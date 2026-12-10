import type { Project } from '../projects/project';
import type { SheetsWriter } from '../infra/sheets';

export const NOTICE =
  'Read-only copy of the Dahqaan Pakistan Portal. Changes made here are overwritten at the next copy; change records in the portal.';

/** Projects as sheet rows. Who changed what stays in the portal's audit log, not here. */
export function projectRows(projects: readonly Project[], copiedAt: string): string[][] {
  return [
    [NOTICE],
    [`Copied ${copiedAt}`],
    [],
    ['Name', 'Type', 'Status', 'Goal (PKR)', 'Start', 'End', 'Modules', 'Archived', 'Last changed'],
    ...projects.map((p) => [
      p.name,
      p.type,
      p.status ?? 'Not set',
      p.goal === null ? 'Not set' : String(p.goal),
      p.start ?? 'Not set',
      p.end ?? 'Not set',
      p.modules.join(', '),
      p.archivedAt ? p.archivedAt.slice(0, 10) : 'No',
      p.updatedAt.slice(0, 10),
    ]),
  ];
}

/** Refreshes every tab of the read-only copy. Later phases add donations and expenses here. */
export async function copyToSheets(
  writer: SheetsWriter,
  data: { projects: readonly Project[] },
  now = new Date(),
): Promise<void> {
  await writer.replaceTab('Projects', projectRows(data.projects, now.toISOString()));
}
