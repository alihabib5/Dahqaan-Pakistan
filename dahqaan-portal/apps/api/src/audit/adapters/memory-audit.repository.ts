import type { AuditEntry, AuditRepository } from '../audit.repository';

// shortcut: in-memory only, lost on restart; replaced by the Sheets adapter in Phase 3.
export class MemoryAuditRepository implements AuditRepository {
  private readonly entries: AuditEntry[] = [];

  append(entry: AuditEntry) {
    this.entries.push({ ...entry });
    return Promise.resolve();
  }

  list() {
    return Promise.resolve(this.entries.map((e) => ({ ...e })));
  }
}
