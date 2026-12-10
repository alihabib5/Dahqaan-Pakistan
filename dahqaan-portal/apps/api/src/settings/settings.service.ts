import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { PortalConfig } from '@dahqaan/config';
import { type SettingsDto, SettingsDtoSchema, type UpdateSettingsBody } from '@dahqaan/shared';
import { ulid } from 'ulid';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import type { RequestContext } from '../common/request-context';
import type { Project, ProjectsRepository } from '../projects/project';
import { PORTAL_CONFIG, PROJECTS_REPOSITORY, SETTINGS_REPOSITORY } from '../tokens';
import type { Settings, SettingsRepository } from './settings.repository';

/** The schema is the allow-list: fields it does not name (updatedBy) are dropped. */
export const toSettingsDto = (s: Settings): SettingsDto => SettingsDtoSchema.parse(s);

const isTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Names of the top-level settings that differ, for the audit log (values can be long). */
const changedKeys = (a: object, b: object): string[] =>
  Object.keys(b).filter(
    (k) =>
      JSON.stringify((a as Record<string, unknown>)[k]) !==
      JSON.stringify((b as Record<string, unknown>)[k]),
  );

@Injectable()
export class SettingsService implements OnModuleInit {
  constructor(
    @Inject(SETTINGS_REPOSITORY) private readonly repo: SettingsRepository,
    @Inject(PROJECTS_REPOSITORY) private readonly projects: ProjectsRepository,
    @Inject(PORTAL_CONFIG) private readonly config: PortalConfig,
    private readonly audit: AuditService,
  ) {}

  /** CONFIG seeds settings and projects once; after that the app is the source of truth. */
  async onModuleInit(): Promise<void> {
    if (await this.repo.get()) return;
    const now = new Date().toISOString();
    const c = this.config;
    const settings: Settings = {
      brand: c.brand,
      currency: c.currency,
      languages: c.languages,
      paymentMethods: c.paymentMethods,
      expenseCategories: c.expenseCategories,
      publicTransparency: c.publicTransparency,
      publicDonationForm: c.publicDonationForm,
      modules: c.modules,
      updatedAt: now,
      updatedBy: null,
      version: 1,
    };
    const projects: Project[] = c.projects.map((p) => ({
      id: ulid(),
      name: p.name,
      type: p.type,
      status: p.status === 'archived' ? null : p.status,
      goal: p.goal,
      start: p.start,
      end: p.end,
      modules: p.modules,
      archivedAt: p.status === 'archived' ? now : null,
      createdAt: now,
      updatedAt: now,
      updatedBy: null,
      version: 1,
    }));
    if (await this.repo.seed(settings, projects)) {
      await this.audit.record({
        action: 'settings.seeded',
        resourceType: 'settings',
        details: { projects: projects.length },
      });
    }
  }

  async get(): Promise<Settings> {
    const s = await this.repo.get();
    if (!s)
      throw new AppError(
        'STORE_UNAVAILABLE',
        'The portal is still being set up. Try again shortly.',
      );
    return s;
  }

  async update(
    ctx: RequestContext,
    body: UpdateSettingsBody,
    requestId: string | null,
  ): Promise<SettingsDto> {
    const current = await this.get();
    if (!isTimeZone(body.brand.timeZone)) {
      throw new AppError('VALIDATION_FAILED', 'Unknown time zone.', {
        'brand.timeZone': ['Not a known time zone (for example Asia/Karachi)'],
      });
    }
    const removed = current.modules.filter((m) => !body.modules.includes(m));
    if (removed.length > 0) {
      const using = (await this.projects.list()).filter(
        (p) => !p.archivedAt && p.modules.some((m) => removed.includes(m)),
      );
      if (using.length > 0) {
        throw new AppError('VALIDATION_FAILED', 'Some projects still use these modules.', {
          modules: [
            `Switch them off in these projects first: ${using.map((p) => p.name).join(', ')}`,
          ],
        });
      }
    }
    const { version, ...fields } = body;
    const next: Settings = {
      ...fields,
      updatedAt: new Date().toISOString(),
      updatedBy: ctx.user.id,
      version: version + 1,
    };
    await this.repo.update(next);
    await this.audit.record({
      action: 'settings.updated',
      resourceType: 'settings',
      actorUserId: ctx.user.id,
      details: { changed: changedKeys(current, fields).join(', ') },
      requestId,
    });
    return toSettingsDto(next);
  }
}
