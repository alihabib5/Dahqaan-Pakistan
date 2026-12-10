export interface AuditEntry {
  id: string;
  at: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  projectId: string | null;
  /** Redacted details: never names, contacts or secrets. */
  details: Record<string, string | number | boolean | null>;
  requestId: string | null;
  ipHash: string | null;
}

export interface AuditFilter {
  action?: string;
  actorUserId?: string;
  projectId?: string;
  /** Inclusive ISO time bounds. */
  from?: string;
  to?: string;
  /** Entries older than this id (ids are time-ordered ULIDs). */
  before?: string;
  limit: number;
}

/** Append-only by design: there is no update or delete. */
export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>;
  /** Newest first. */
  list(filter: AuditFilter): Promise<AuditEntry[]>;
}
