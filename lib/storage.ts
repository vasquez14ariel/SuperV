import type { DB } from './types';
import { COLLECTIONS } from './types';
import { buildSeed, DB_VERSION } from './seed';
import { sha256 } from './hash';
import { verifyChain } from './audit';
import { uid } from './utils';

export const KEY = 'uitscc.db';
export const KEY_BAK = 'uitscc.db.bak';
const KEY_BAK_TS = 'uitscc.db.bakts';
export const APP_ID = 'ultimate-it-supervisor-command-center';
const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

const EXTRA_ARRAYS = ['kpiHistory', 'activity', 'audit', 'sysNotices', 'readIds'] as const;
const DANGEROUS = new Set(['__proto__', 'constructor', 'prototype']);

export const emptyDB = (): DB => ({
  version: DB_VERSION, tickets: [], rcas: [], assets: [], vendors: [], maintenance: [], onboarding: [], offboarding: [], roadmap: [],
  kpiHistory: [], activity: [], audit: [], sysNotices: [], readIds: [],
});

function hasDangerousKeys(v: any, depth = 0): boolean {
  if (!v || typeof v !== 'object' || depth > 12) return false;
  for (const k of Object.keys(v)) if (DANGEROUS.has(k) || hasDangerousKeys(v[k], depth + 1)) return true;
  return false;
}

export type Validation = { ok: true; db: DB; warnings: string[] } | { ok: false; error: string };

/** Structural validation + normalisation of a database object (used by load, import and restore). */
export function validateDB(raw: any): Validation {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'File is not a database object.' };
  if (hasDangerousKeys(raw)) return { ok: false, error: 'File contains forbidden keys and was rejected.' };
  const warnings: string[] = [];
  const db: any = { version: DB_VERSION };
  if (typeof raw.version === 'number' && raw.version > DB_VERSION) return { ok: false, error: `Database version ${raw.version} is newer than this app (${DB_VERSION}). Update the app first.` };
  for (const c of [...COLLECTIONS, ...EXTRA_ARRAYS]) {
    const v = raw[c];
    if (v === undefined) { db[c] = []; if ((COLLECTIONS as string[]).includes(c)) warnings.push(`Collection "${c}" missing - treated as empty.`); continue; }
    if (!Array.isArray(v)) return { ok: false, error: `"${c}" must be a list.` };
    db[c] = v;
  }
  for (const c of COLLECTIONS) {
    const bad = db[c].filter((r: any) => !r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id);
    if (bad.length) { warnings.push(`${bad.length} invalid record(s) removed from "${c}".`); db[c] = db[c].filter((r: any) => r && typeof r === 'object' && typeof r.id === 'string' && r.id); }
    const ids = new Set<string>(); const dup = db[c].filter((r: any) => (ids.has(r.id) ? true : (ids.add(r.id), false)));
    if (dup.length) { warnings.push(`${dup.length} duplicate id(s) removed from "${c}".`); const seen = new Set<string>(); db[c] = db[c].filter((r: any) => (seen.has(r.id) ? false : (seen.add(r.id), true))); }
  }
  const oneOf = (v: any, list: readonly string[], d: string) => (list.includes(v) ? v : d);
  db.tickets = db.tickets.map((t: any) => ({ ...t, priority: oneOf(t.priority, ['Low', 'Medium', 'High', 'Critical'], 'Medium'), status: oneOf(t.status, ['Open', 'In Progress', 'Pending', 'Resolved', 'Closed'], 'Open'), dateClosed: t.dateClosed || '' }));
  db.assets = db.assets.map((a: any) => ({ ...a, status: oneOf(a.status, ['Available', 'Assigned', 'Under Repair', 'Retired', 'Lost'], 'Available'), condition: oneOf(a.condition, ['New', 'Good', 'Fair', 'Poor'], 'Good'), verified: !!a.verified }));
  db.rcas = db.rcas.map((r: any) => ({ ...r, category: oneOf(r.category, ['People', 'Process', 'Technology', 'Vendor', 'Environment'], 'Technology'), status: oneOf(r.status, ['Open', 'In Review', 'Closed'], 'Open'), affectedUsers: Number(r.affectedUsers) || 0 }));
  db.vendors = db.vendors.map((v: any) => ({ ...v, slaTarget: Number(v.slaTarget) || 0, currentSla: Number(v.currentSla) || 0, avgResolutionHrs: Number(v.avgResolutionHrs) || 0, status: oneOf(v.status, ['Active', 'Under Review', 'Inactive'], 'Active') }));
  db.maintenance = db.maintenance.map((m: any) => ({ ...m, completed: m.completed || '', status: oneOf(m.status, ['Scheduled', 'In Progress', 'Completed', 'Overdue'], 'Scheduled') }));
  for (const c of ['onboarding', 'offboarding'] as const) db[c] = db[c].map((r: any) => ({ ...r, items: r.items && typeof r.items === 'object' && !Array.isArray(r.items) ? r.items : {} }));
  db.roadmap = db.roadmap.map((r: any) => ({ ...r, phase: [30, 60, 90].includes(r.phase) ? r.phase : 30, done: !!r.done }));
  if (!db.kpiHistory.length) { db.kpiHistory = buildSeed().kpiHistory; }
  return { ok: true, db: db as DB, warnings };
}

export type LoadResult = { db: DB; source: 'primary' | 'backup' | 'seed'; notes: string[] };

export function loadDB(): LoadResult {
  const notes: string[] = [];
  for (const [k, source] of [[KEY, 'primary'], [KEY_BAK, 'backup']] as const) {
    try {
      const s = localStorage.getItem(k);
      if (!s) continue;
      const v = validateDB(JSON.parse(s));
      if (v.ok) { if (source === 'backup') notes.push('The main database was unreadable; restored from the local safety copy.'); return { db: v.db, source, notes: [...notes, ...v.warnings] }; }
    } catch { /* try next */ }
  }
  return { db: buildSeed(), source: 'seed', notes };
}

export function saveDB(db: DB): { ok: boolean; error?: string; bytes?: number } {
  try {
    const s = JSON.stringify(db);
    // Rolling safety copy of the previous good state, refreshed at most every 10 minutes.
    const prev = localStorage.getItem(KEY);
    const ts = +(localStorage.getItem(KEY_BAK_TS) || 0);
    if (prev && Date.now() - ts > 600000) { try { localStorage.setItem(KEY_BAK, prev); localStorage.setItem(KEY_BAK_TS, String(Date.now())); } catch { /* quota: skip safety copy */ } }
    localStorage.setItem(KEY, s);
    return { ok: true, bytes: s.length };
  } catch (e: any) {
    return { ok: false, error: e?.name === 'QuotaExceededError' ? 'Browser storage is full. Export a backup and remove old data.' : String(e?.message || e) };
  }
}

export const countsOf = (db: DB) => Object.fromEntries(COLLECTIONS.map((c) => [c, db[c].length]));

/** ---------------- Export / import envelope ---------------- */
export interface Envelope { meta: { app: string; schema: number; exportedAt: string; exportedBy: string; counts: Record<string, number>; checksum: string }; data: DB }

export function makeEnvelope(db: DB, by: string): Envelope {
  return { meta: { app: APP_ID, schema: DB_VERSION, exportedAt: new Date().toISOString(), exportedBy: by, counts: countsOf(db), checksum: sha256(JSON.stringify(db)) }, data: db };
}

export type ParsedImport = { ok: true; db: DB; warnings: string[]; checksum: 'valid' | 'mismatch' | 'none'; chain: ReturnType<typeof verifyChain>; meta?: Envelope['meta'] } | { ok: false; error: string };

export function parseImport(text: string): ParsedImport {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: 'File is larger than 25 MB.' };
  let j: any;
  try { j = JSON.parse(text); } catch { return { ok: false, error: 'File is not valid JSON.' }; }
  const isEnv = j && typeof j === 'object' && j.meta && j.data;
  if (isEnv && j.meta.app !== APP_ID) return { ok: false, error: 'This file was not exported by the IT Command Center.' };
  const payload = isEnv ? j.data : j;
  const v = validateDB(payload);
  if (!v.ok) return v;
  let checksum: 'valid' | 'mismatch' | 'none' = 'none';
  if (isEnv && j.meta.checksum) checksum = sha256(JSON.stringify(payload)) === j.meta.checksum ? 'valid' : 'mismatch';
  return { ok: true, db: v.db, warnings: v.warnings, checksum, chain: verifyChain(v.db.audit), meta: isEnv ? j.meta : undefined };
}

/** ---------------- Backups (IndexedDB, with localStorage fallback) ---------------- */
export interface BackupMeta { id: string; ts: string; label: string; auto: boolean; size: number; counts: Record<string, number>; by: string }
type BackupRec = BackupMeta & { json: string };
const IDB = 'uitscc-backups', STORE = 'backups', LS_FALLBACK = 'uitscc.backups';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open(IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openIdb();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode); const rq = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); res(rq.result); };
    t.onerror = t.onabort = () => { db.close(); rej(t.error); };
  });
}
const lsRead = (): BackupRec[] => { try { return JSON.parse(localStorage.getItem(LS_FALLBACK) || '[]'); } catch { return []; } };
const lsWrite = (l: BackupRec[]) => { try { localStorage.setItem(LS_FALLBACK, JSON.stringify(l)); } catch { /* ignore */ } };
const strip = ({ json, ...m }: BackupRec): BackupMeta => m;

export async function listBackups(): Promise<BackupMeta[]> {
  let all: BackupRec[] = [];
  try { all = await tx('readonly', (s) => s.getAll() as IDBRequest<BackupRec[]>); } catch { all = lsRead(); }
  return all.map(strip).sort((a, b) => b.ts.localeCompare(a.ts));
}
export async function saveBackup(db: DB, label: string, by: string, auto: boolean): Promise<BackupMeta> {
  const json = JSON.stringify(makeEnvelope(db, by));
  const rec: BackupRec = { id: uid(), ts: new Date().toISOString(), label, auto, size: json.length, counts: countsOf(db), by, json };
  try { await tx('readwrite', (s) => s.put(rec)); } catch { const l = [rec, ...lsRead()].slice(0, 3); lsWrite(l); }
  await pruneBackups();
  return strip(rec);
}
export async function getBackup(id: string): Promise<string | null> {
  try { const r = await tx('readonly', (s) => s.get(id) as IDBRequest<BackupRec | undefined>); if (r) return r.json; } catch { /* fallthrough */ }
  return lsRead().find((b) => b.id === id)?.json ?? null;
}
export async function deleteBackup(id: string) {
  try { await tx('readwrite', (s) => s.delete(id)); } catch { /* ignore */ }
  lsWrite(lsRead().filter((b) => b.id !== id));
}
/** Keep the 10 newest automatic snapshots; manual backups are never pruned. */
async function pruneBackups() {
  const autos = (await listBackups()).filter((b) => b.auto).slice(10);
  for (const b of autos) await deleteBackup(b.id);
}
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try { const e = await navigator.storage?.estimate?.(); return e ? { usage: e.usage || 0, quota: e.quota || 0 } : null; } catch { return null; }
}
