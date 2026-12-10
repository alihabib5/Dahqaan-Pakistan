import { Inject, Injectable } from '@nestjs/common';
import {
  can,
  type CreateProjectBody,
  type ProjectDto,
  type UpdateProjectBody,
} from '@dahqaan/shared';
import { ulid } from 'ulid';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import type { RequestContext } from '../common/request-context';
import { SettingsService } from '../settings/settings.service';
import { PROJECTS_REPOSITORY } from '../tokens';
import {
  assertModulesAllowed,
  type Project,
  type ProjectsRepository,
  toProjectDto,
} from './project';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(PROJECTS_REPOSITORY) private readonly repo: ProjectsRepository,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** Only the projects this person may see: all for org-wide roles, assigned ones otherwise. */
  async list(ctx: RequestContext): Promise<ProjectDto[]> {
    const all = await this.repo.list();
    return all.filter((p) => can(ctx.actor, 'project.view', p.id)).map(toProjectDto);
  }

  async get(id: string): Promise<Project> {
    const p = await this.repo.find(id);
    if (!p) throw new AppError('NOT_FOUND', 'Project not found.');
    return p;
  }

  /** For role grants: the project must exist and be open. */
  async assertAssignable(id: string): Promise<void> {
    const p = await this.repo.find(id);
    if (!p)
      throw new AppError('VALIDATION_FAILED', 'That project does not exist.', {
        projectId: ['Pick a project'],
      });
    if (p.archivedAt)
      throw new AppError('VALIDATION_FAILED', 'That project is archived.', {
        projectId: ['Pick an open project'],
      });
  }

  async create(ctx: RequestContext, body: CreateProjectBody, requestId: string | null) {
    assertModulesAllowed(body.modules, (await this.settings.get()).modules);
    const now = new Date().toISOString();
    const project: Project = {
      ...body,
      id: ulid(),
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      updatedBy: ctx.user.id,
      version: 1,
    };
    await this.repo.insert(project);
    await this.record(ctx, 'project.created', project, requestId);
    return toProjectDto(project);
  }

  async update(ctx: RequestContext, id: string, body: UpdateProjectBody, requestId: string | null) {
    const current = await this.get(id);
    if (current.archivedAt)
      throw new AppError(
        'VALIDATION_FAILED',
        'This project is archived. Restore it before editing.',
      );
    assertModulesAllowed(
      // Modules already on stay allowed, so switching one off for the organisation never blocks edits.
      body.modules.filter((m) => !current.modules.includes(m)),
      (await this.settings.get()).modules,
    );
    const { version, ...fields } = body;
    const next: Project = {
      ...current,
      ...fields,
      updatedAt: new Date().toISOString(),
      updatedBy: ctx.user.id,
      version: version + 1,
    };
    await this.repo.update(next);
    await this.record(ctx, 'project.updated', next, requestId);
    return toProjectDto(next);
  }

  async setArchived(
    ctx: RequestContext,
    id: string,
    version: number,
    archived: boolean,
    requestId: string | null,
  ) {
    const current = await this.get(id);
    if (Boolean(current.archivedAt) === archived) return toProjectDto(current);
    const now = new Date().toISOString();
    const next: Project = {
      ...current,
      archivedAt: archived ? now : null,
      updatedAt: now,
      updatedBy: ctx.user.id,
      version: version + 1,
    };
    await this.repo.update(next);
    await this.record(ctx, archived ? 'project.archived' : 'project.restored', next, requestId);
    return toProjectDto(next);
  }

  private record(ctx: RequestContext, action: string, p: Project, requestId: string | null) {
    return this.audit.record({
      action,
      resourceType: 'project',
      resourceId: p.id,
      projectId: p.id,
      actorUserId: ctx.user.id,
      details: { version: p.version },
      requestId,
    });
  }
}
