import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req } from '@nestjs/common';
import {
  CreateProjectBodySchema,
  IdSchema,
  type ProjectDto,
  UpdateProjectBodySchema,
  VersionBodySchema,
} from '@dahqaan/shared';
import { Allow, SignedIn } from '../auth/access.decorators';
import { parse } from '../common/parse';
import { contextOf, requestIdOf, type AppRequest } from '../common/request-context';
import { toProjectDto } from './project';
import { ProjectsService } from './projects.service';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  /** Signed in is enough: the list is filtered to what the person may see (none while pending). */
  @SignedIn()
  @Get()
  list(@Req() req: AppRequest): Promise<ProjectDto[]> {
    return this.projects.list(contextOf(req));
  }

  @Allow('project.create')
  @Post()
  create(@Req() req: AppRequest, @Body() body: unknown): Promise<ProjectDto> {
    return this.projects.create(
      contextOf(req),
      parse(CreateProjectBodySchema, body),
      requestIdOf(req),
    );
  }

  @Allow('project.view', 'projectId')
  @Get(':projectId')
  async get(@Param('projectId') projectId: string): Promise<ProjectDto> {
    return toProjectDto(await this.projects.get(parse(IdSchema, projectId)));
  }

  @Allow('project.settings.edit', 'projectId')
  @Patch(':projectId')
  update(
    @Req() req: AppRequest,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<ProjectDto> {
    return this.projects.update(
      contextOf(req),
      parse(IdSchema, projectId),
      parse(UpdateProjectBodySchema, body),
      requestIdOf(req),
    );
  }

  @Allow('project.archive')
  @Post(':projectId/archive')
  @HttpCode(200)
  archive(
    @Req() req: AppRequest,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<ProjectDto> {
    const { version } = parse(VersionBodySchema, body);
    return this.projects.setArchived(
      contextOf(req),
      parse(IdSchema, projectId),
      version,
      true,
      requestIdOf(req),
    );
  }

  @Allow('project.archive')
  @Post(':projectId/restore')
  @HttpCode(200)
  restore(
    @Req() req: AppRequest,
    @Param('projectId') projectId: string,
    @Body() body: unknown,
  ): Promise<ProjectDto> {
    const { version } = parse(VersionBodySchema, body);
    return this.projects.setArchived(
      contextOf(req),
      parse(IdSchema, projectId),
      version,
      false,
      requestIdOf(req),
    );
  }
}
