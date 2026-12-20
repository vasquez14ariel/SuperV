import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ActivityEntry, AuditEntry, Collection, DB, Role } from './types';
import { COLLECTIONS } from './types';
import { SUPABASE_ENABLED, SUPABASE_KEY, SUPABASE_URL } from './config';

export const supabase: SupabaseClient | null = SUPABASE_ENABLED
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  : null;

export const TABLE: Record<Collection, string> = {
  tickets: 'tickets', rcas: 'rcas', assets: 'assets', vendors: 'vendors', maintenance: 'maintenance_tasks',
  onboarding: 'onboarding_records', offboarding: 'offboarding_records', roadmap: 'roadmap_items',
};

const snake = (k: string) => k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const OPTIONAL = new Set(['csat', 'doneDate', 'notes']);
const SERVER_ONLY = new Set(['created_at', 'updated_at', 'created_by', 'updated_by']);

export function toRow(rec: any) {
  const o: any = {};
  for (const [k, v] of Object.entries(rec)) { if (v === undefined) continue; o[snake(k)] = v === '' ? null : v; }
  return o;
}
export function fromRow(row: any) {
  const o: any = {};
  for (const [k, v] of Object.entries(row)) {
    if (SERVER_ONLY.has(k)) continue;
    const ck = camel(k);
    if (v === null) { if (!OPTIONAL.has(ck)) o[ck] = ''; continue; }
    o[ck] = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v).toISOString() : v;
  }
  return o;
}
const auditToRow = (e: AuditEntry) => ({ id: e.id, ts: e.ts, actor: e.actor, role: e.role, action: e.action, entity: e.entity, entity_id: e.entityId ?? null, summary: e.summary, before_state: e.before === undefined ? null : JSON.stringify(e.before), after_state: e.after === undefined ? null : JSON.stringify(e.after), prev_hash: e.prevHash, hash: e.hash });
const auditFromRow = (r: any): AuditEntry => ({ id: r.id, ts: r.ts, actor: r.actor, role: r.role, action: r.action, entity: r.entity, entityId: r.entity_id ?? undefined, summary: r.summary, before: r.before_state ? JSON.parse(r.before_state) : undefined, after: r.after_state ? JSON.parse(r.after_state) : undefined, prevHash: r.prev_hash, hash: r.hash });

/* ---------------- Offline outbox: writes are queued locally and flushed when online ---------------- */
export type Op =
  | { k: 'upsert'; coll: Collection; id: string; rec: any }
  | { k: 'delete'; coll: Collection; id: string }
  | { k: 'audit'; rec: AuditEntry }
  | { k: 'activity'; rec: ActivityEntry };
const OB = 'uitscc.outbox';
export const readOutbox = (): Op[] => { try { return JSON.parse(localStorage.getItem(OB) || '[]'); } catch { return []; } };
export const writeOutbox = (o: Op[]) => { try { localStorage.setItem(OB, JSON.stringify(o)); } catch { /* ignore */ } };
export const enqueue = (ops: Op[]) => { if (supabase && ops.length) writeOutbox([...readOutbox(), ...ops]); };

const isDenied = (e: any) => e && (e.code === '42501' || e.code === 'PGRST301' || e.status === 401 || e.status === 403);

async function sendBatch(batch: Op[]): Promise<any> {
  const h = batch[0];
  if (h.k === 'upsert') return (await supabase!.from(TABLE[h.coll]).upsert(batch.map((o) => toRow((o as any).rec)), { onConflict: 'id' })).error;
  if (h.k === 'delete') return (await supabase!.from(TABLE[h.coll]).delete().eq('id', h.id)).error;
  if (h.k === 'audit') return (await supabase!.from('audit_log').upsert(batch.map((o) => auditToRow((o as any).rec)), { onConflict: 'id', ignoreDuplicates: true })).error;
  return (await supabase!.from('activity_log').upsert(batch.map((o) => { const r = (o as any).rec as ActivityEntry; return { id: r.id, ts: r.ts, actor: r.actor, role: r.role, type: r.type, message: r.message }; }), { onConflict: 'id', ignoreDuplicates: true })).error;
}

export async function flushOutbox(): Promise<{ sent: number; left: number; rejected: number; error?: string }> {
  if (!supabase) return { sent: 0, left: 0, rejected: 0 };
  let q = readOutbox(); let sent = 0, rejected = 0;
  while (q.length) {
    const h = q[0]; let n = 1;
    if (h.k !== 'delete') while (n < 100 && q[n] && q[n].k === h.k && (h.k === 'upsert' ? (q[n] as any).coll === (h as any).coll : true)) n++;
    const err = await sendBatch(q.slice(0, n));
    if (err && !isDenied(err)) { writeOutbox(q); return { sent, left: q.length, rejected, error: err.message }; }
    if (err) rejected += n; else sent += n;
    q = q.slice(n);
  }
  writeOutbox([]);
  return { sent, left: 0, rejected };
}

export async function pullAll(): Promise<{ data?: Partial<DB>; error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const out: any = {};
  const res = await Promise.all(COLLECTIONS.map((c) => supabase!.from(TABLE[c]).select('*')));
  for (let i = 0; i < COLLECTIONS.length; i++) {
    const { data, error } = res[i];
    if (error) return { error: `${TABLE[COLLECTIONS[i]]}: ${error.message}` };
    out[COLLECTIONS[i]] = (data || []).map(fromRow);
  }
  const [a, b] = await Promise.all([
    supabase.from('audit_log').select('*').order('ts', { ascending: false }).limit(1000),
    supabase.from('activity_log').select('*').order('ts', { ascending: false }).limit(500),
  ]);
  if (!a.error) out.audit = (a.data || []).map(auditFromRow).reverse();
  if (!b.error) out.activity = (b.data || []).map((r: any) => ({ id: r.id, ts: r.ts, actor: r.actor, role: r.role, type: r.type, message: r.message }));
  return { data: out };
}

/** Operations needed to turn `prev` into `next` on the server (used for import / restore / reset). */
export function diffOps(prev: DB, next: DB): Op[] {
  const ops: Op[] = [];
  for (const c of COLLECTIONS) {
    const before = new Map<string, string>((prev[c] as any[]).map((r) => [r.id, JSON.stringify(r)]));
    const nowIds = new Set<string>();
    (next[c] as any[]).forEach((r) => { nowIds.add(r.id); if (before.get(r.id) !== JSON.stringify(r)) ops.push({ k: 'upsert', coll: c, id: r.id, rec: r }); });
    before.forEach((_, id) => { if (!nowIds.has(id)) ops.push({ k: 'delete', coll: c, id }); });
  }
  return ops;
}

export async function fetchProfile(uid: string): Promise<{ name?: string; role?: Role } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('full_name, role').eq('id', uid).maybeSingle();
  if (error || !data) return null;
  return { name: data.full_name || undefined, role: data.role as Role };
}
export async function listProfiles() {
  if (!supabase) return [];
  const { data } = await supabase.from('profiles').select('id, full_name, email, role').order('full_name');
  return (data || []) as { id: string; full_name: string; email: string; role: Role }[];
}
export async function setProfileRole(id: string, role: Role) {
  if (!supabase) return 'Supabase is not configured.';
  const { error } = await supabase.from('profiles').update({ role }).eq('id', id);
  return error?.message || null;
}
