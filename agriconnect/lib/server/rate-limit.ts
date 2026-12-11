// shortcut: counts live in each server instance's memory, so the limit is per instance, not global. Fine against a stray script; move to a shared store if real abuse appears.
const hits = new Map<string, number[]>();

/** True if `key` is still under `max` hits in the last `windowMs`. */
export function allow(key: string, max: number, windowMs = 60_000, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) hits.clear();
  return true;
}
