import 'server-only';
import { ProjectDtoSchema, SettingsDtoSchema } from '@dahqaan/shared';
import { apiGet } from './api';

/** A project page's data: the project (or why it can't be shown) and the settings it needs. */
export async function loadProject(id: string) {
  const [project, settings] = await Promise.all([
    apiGet(`/projects/${encodeURIComponent(id)}`, ProjectDtoSchema),
    apiGet('/settings', SettingsDtoSchema),
  ]);
  return { project, settings };
}

export function projectProblem(status: number): string {
  if (status === 403) return 'You do not have a role on this project.';
  if (status === 404 || status === 400) return 'This project does not exist.';
  return 'The project could not be loaded. Try again in a minute.';
}
