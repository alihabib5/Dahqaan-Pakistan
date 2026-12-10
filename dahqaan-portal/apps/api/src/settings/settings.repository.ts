import type { SettingsDto } from '@dahqaan/shared';
import type { Project } from '../projects/project';

export type Settings = SettingsDto & { updatedBy: string | null };

export interface SettingsRepository {
  get(): Promise<Settings | null>;
  /** Fails with VERSION_CONFLICT unless the stored version is settings.version - 1. */
  update(settings: Settings): Promise<void>;
  /**
   * Writes the first settings and projects in one transaction, only if nothing was seeded before.
   * Returns false when another instance (or an earlier run) already did it.
   */
  seed(settings: Settings, projects: readonly Project[]): Promise<boolean>;
}
