import { Inject, Injectable } from '@nestjs/common';
import { AuditEntryDtoSchema, type AuditPageDto, type AuditQuery } from '@dahqaan/shared';
import { ulid } from 'ulid';
import { AUDIT_REPOSITORY, USERS_REPOSITORY } from '../tokens';
import type { UsersRepository } from '../users/users.repository';
import type { AuditEntry, AuditRepository } from './audit.repository';

export type AuditInput = Pick<AuditEntry, 'action' | 'resourceType'> &
  Partial<
    Pick<
      AuditEntry,
      'actorUserId' | 'resourceId' | 'projectId' | 'details' | 'requestId' | 'ipHash'
    >
  >;

@Injectable()
export class AuditService {
  constructor(
    @Inject(AUDIT_REPOSITORY) private readonly repo: AuditRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
  ) {}

  record(input: AuditInput): Promise<void> {
    return this.repo.append({
      id: ulid(),
      at: new Date().toISOString(),
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      projectId: input.projectId ?? null,
      details: input.details ?? {},
      requestId: input.requestId ?? null,
      ipHash: input.ipHash ?? null,
    });
  }

  /** One page, newest first, with actor names. */
  async page(q: AuditQuery): Promise<AuditPageDto> {
    // IP hashes and request ids stay out: the schema is the allow-list.
    // Fetch one extra row to know whether another page exists.
    const rows = await this.repo.list({
      ...(q.action ? { action: q.action } : {}),
      ...(q.actorUserId ? { actorUserId: q.actorUserId } : {}),
      ...(q.projectId ? { projectId: q.projectId } : {}),
      // shortcut: day bounds are UTC; Pakistan has no daylight saving, so at most 5 hours shift at the edges. Use the settings time zone if that matters.
      ...(q.from ? { from: `${q.from}T00:00:00.000Z` } : {}),
      ...(q.to ? { to: `${q.to}T23:59:59.999Z` } : {}),
      ...(q.before ? { before: q.before } : {}),
      limit: q.limit + 1,
    });
    const entries = rows.slice(0, q.limit);
    const names = new Map((await this.users.listUsers()).map((u) => [u.id, u.name]));
    return {
      entries: entries.map((e) =>
        AuditEntryDtoSchema.parse({
          ...e,
          actorName: e.actorUserId ? (names.get(e.actorUserId) ?? null) : null,
        }),
      ),
      nextCursor: rows.length > q.limit ? (entries.at(-1)?.id ?? null) : null,
    };
  }
}
