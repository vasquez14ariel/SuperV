import { sha256 } from './hash';
import type { AuditEntry } from './types';

export function entryHash(e: Omit<AuditEntry, 'hash'>): string {
  return sha256(
    e.prevHash +
      JSON.stringify([e.id, e.ts, e.actor, e.role, e.action, e.entity, e.entityId ?? '', e.summary, JSON.stringify(e.before ?? null), JSON.stringify(e.after ?? null)]),
  );
}

/** Verifies every entry hashes correctly and links to the previous one. */
export function verifyChain(list: AuditEntry[]): { ok: boolean; checked: number; brokenAt?: number } {
  for (let i = 0; i < list.length; i++) {
    const { hash, ...rest } = list[i];
    if (entryHash(rest) !== hash) return { ok: false, checked: i, brokenAt: i };
    if (i > 0 && list[i].prevHash !== list[i - 1].hash) return { ok: false, checked: i, brokenAt: i };
  }
  return { ok: true, checked: list.length };
}
