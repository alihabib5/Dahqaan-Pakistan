import { Controller, Delete, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { IdSchema, type SessionDto } from '@dahqaan/shared';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../common/app-error';
import { parse } from '../common/parse';
import {
  contextOf,
  requestIdOf,
  type AppRequest,
  type RequestContext,
} from '../common/request-context';
import { UsersService } from '../users/users.service';
import { Allow, SignedIn } from './access.decorators';
import { SessionService, type Session } from './session.service';

const toDto = (s: Session, currentId: string): SessionDto => ({
  id: s.id,
  current: s.id === currentId,
  createdAt: s.createdAt,
  lastSeenAt: s.lastSeenAt,
  userAgent: s.userAgent,
});

@Controller()
export class SessionsController {
  constructor(
    private readonly sessions: SessionService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  @SignedIn()
  @Get('sessions')
  async mine(@Req() req: AppRequest): Promise<SessionDto[]> {
    const ctx = contextOf(req);
    return (await this.sessions.listForUser(ctx.user.id)).map((s) => toDto(s, ctx.session.id));
  }

  @SignedIn()
  @Post('sessions/revoke-others')
  async revokeOthers(@Req() req: AppRequest): Promise<{ revoked: number }> {
    const ctx = contextOf(req);
    const revoked = await this.sessions.revokeAllForUser(ctx.user.id, ctx.session.id);
    await this.audit.record({
      action: 'session.revoked_others',
      resourceType: 'user',
      resourceId: ctx.user.id,
      actorUserId: ctx.user.id,
      details: { revoked },
      requestId: requestIdOf(req),
    });
    return { revoked };
  }

  @Allow('session.manageOthers')
  @Get('users/:id/sessions')
  async ofUser(@Req() req: AppRequest, @Param('id') id: string): Promise<SessionDto[]> {
    const ctx = contextOf(req);
    const userId = parse(IdSchema, id);
    if (userId !== ctx.user.id) await this.users.manageable(ctx, userId);
    return (await this.sessions.listForUser(userId)).map((s) => toDto(s, ctx.session.id));
  }

  @SignedIn()
  @Delete('sessions/:id')
  @HttpCode(204)
  async revokeOwn(@Req() req: AppRequest, @Param('id') id: string): Promise<void> {
    const ctx = contextOf(req);
    await this.end(ctx, ctx.user.id, id, requestIdOf(req));
  }

  @Allow('session.manageOthers')
  @Delete('users/:id/sessions/:sessionId')
  @HttpCode(204)
  async revokeOfUser(
    @Req() req: AppRequest,
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
  ): Promise<void> {
    const ctx = contextOf(req);
    const userId = parse(IdSchema, id);
    if (userId !== ctx.user.id) await this.users.manageable(ctx, userId);
    await this.end(ctx, userId, sessionId, requestIdOf(req));
  }

  /** Unknown sessions and other people's sessions look the same: not found. */
  private async end(
    ctx: RequestContext,
    userId: string,
    sessionId: string,
    requestId: string | null,
  ): Promise<void> {
    const session = await this.sessions.byId(sessionId);
    if (!session || session.userId !== userId)
      throw new AppError('NOT_FOUND', 'Session not found.');
    await this.sessions.revoke(session);
    await this.audit.record({
      action: 'session.revoked',
      resourceType: 'user',
      resourceId: userId,
      actorUserId: ctx.user.id,
      requestId,
    });
  }
}
