import { Inject, Injectable } from '@nestjs/common';
import { ulid } from 'ulid';
import { AUDIT_REPOSITORY } from '../tokens';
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
  constructor(@Inject(AUDIT_REPOSITORY) private readonly repo: AuditRepository) {}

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
}
