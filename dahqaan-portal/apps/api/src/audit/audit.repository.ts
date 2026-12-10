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

/** Append-only by design: there is no update or delete. */
export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>;
  list(): Promise<AuditEntry[]>;
}
