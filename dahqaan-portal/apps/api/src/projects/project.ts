import { type ModuleKey, type ProjectDto, ProjectDtoSchema } from '@dahqaan/shared';
import { AppError } from '../common/app-error';

export type Project = ProjectDto & { updatedBy: string | null };

export interface ProjectsRepository {
  list(): Promise<Project[]>;
  find(id: string): Promise<Project | null>;
  /** Fails with VALIDATION_FAILED on a duplicate name. */
  insert(project: Project): Promise<void>;
  /** Fails with VERSION_CONFLICT unless the stored version is project.version - 1. */
  update(project: Project): Promise<void>;
}

/** A project may switch on only modules the organisation has switched on. */
export function assertModulesAllowed(modules: readonly ModuleKey[], allowed: readonly ModuleKey[]) {
  const extra = modules.filter((m) => !allowed.includes(m));
  if (extra.length > 0) {
    throw new AppError('VALIDATION_FAILED', 'Some modules are switched off for the organisation.', {
      modules: [`Not available: ${extra.join(', ')}`],
    });
  }
}

/** The schema is the allow-list: fields it does not name (updatedBy) are dropped. */
export const toProjectDto = (p: Project): ProjectDto => ProjectDtoSchema.parse(p);
