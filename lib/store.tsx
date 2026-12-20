'use client';
/**
 * Central application store.
 *  - Offline-first: every change is committed to memory, persisted to localStorage and (when Supabase is configured) queued in an outbox.
 *  - Every data change writes a hash-chained audit entry (tamper-evident) and a human-readable activity entry.
 *  - Permissions are enforced here (defence in depth) as well as in the UI; denied attempts are themselves audited.
 *  - With Supabase enabled, the database (RLS) is the real security boundary; client checks are UX + early rejection.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityEntry, AuditEntry, Collection, DB, Role, Session, SysNotice } from './types';
import { COLLECTIONS, COLLECTION_LABEL, roleLabel } from './types';
import { can as canDo, type Action } from './rbac';
import { emptyDB, KEY, loadDB, listBackups, saveBackup, getBackup, deleteBackup, saveDB, makeEnvelope, parseImport, type BackupMeta } from './storage';
import { buildSeed } from './seed';
import { entryHash } from './audit';
import { buildNotices, computeKpis } from './metrics';
import { changedKeys, identOf, pick } from './entities';
import { uid, downloadFile } from './utils';
import { SUPABASE_ENABLED } from './config';
import { diffOps, enqueue, flushOutbox, pullAll, readOutbox, supabase, type Op } from './sync';
import { usePwa } from './pwa';

const SESSION_KEY = 'uitscc.session';
const NOTIFY_KEY = 'uitscc.desktopNotify';
const CLOUD_INIT_KEY = 'uitscc.cloudInit';
const DEMO_SESSION: Session = { name: 'Ariel Vasquez', email: 'ariel.vasquez@company.example', role: 'it_supervisor', source: 'demo' };
const PENDING_SESSION: Session = { name: '', role: 'auditor', source: 'supabase' }; // least privilege until sign-in completes
const ACT_CAP = 1000, AUDIT_CAP = 5000;

export type Notice = SysNotice & { read: boolean; live: boolean };
type Toast = { id: number; msg: string; kind: 'success' | 'error' | 'info' };

interface Store {
  db: DB; ready: boolean; session: Session; cloud: boolean; online: boolean;
  setSession: (s: Session) => void; switchRole: (r: Role) => void;
  can: (a: Action, c?: Collection) => boolean;
  create: (c: Collection, rec: any) => any | null;
  update: (c: Collection, id: string, patch: any) => boolean;
  remove: (c: Collection, id: string) => boolean;
  logAudit: (action: string, entity: string, summary: string, extra?: { before?: any; after?: any; entityId?: string }) => void;
  logActivity: (type: string, message: string) => void;
  toast: (msg: string, kind?: Toast['kind']) => void;
  kpis: ReturnType<typeof computeKpis>;
  notices: Notice[]; unread: number; markRead: (id: string) => void; markAllRead: () => void; addEvent: (severity: SysNotice['severity'], title: string, detail: string) => void;
  desktopNotify: boolean; setDesktopNotify: (v: boolean) => void;
  backups: BackupMeta[]; refreshBackups: () => Promise<void>; makeBackup: (label: string) => Promise<boolean>;
  restoreBackup: (id: string) => Promise<boolean>; removeBackup: (id: string) => Promise<void>;
  exportDb: () => void; applyImport: (incoming: DB, mode: 'replace' | 'merge', label: string) => boolean;
  resetDb: (kind: 'sample' | 'empty') => boolean;
  storageError: string | null; lastSaved: number;
  sync: { pending: number; syncing: boolean; lastSync: number; error: string | null };
  syncNow: () => Promise<void>; pullFromCloud: () => Promise<boolean>;
}
const Ctx = createContext<Store>(null as any);
export const useStore = () => useContext(Ctx);

const trim = <T,>(l: T[], n: number) => (l.length > n ? l.slice(l.length - n) : l);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const pwa = usePwa();
  const [db, setDb] = useState<DB>(() => emptyDB());
  const [ready, setReady] = useState(false);
  const [session, setSessionState] = useState<Session>(SUPABASE_ENABLED ? PENDING_SESSION : DEMO_SESSION);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState(0);
  const [desktopNotify, setDesktopNotifyState] = useState(false);
  const [sync, setSync] = useState({ pending: 0, syncing: false, lastSync: 0, error: null as string | null });

  const dbRef = useRef<DB>(db);
  const sessionRef = useRef<Session>(session);
  const saveTimer = useRef<any>(null);
  const flushTimer = useRef<any>(null);
  const flushing = useRef(false);
  const seen = useRef<Set<string> | null>(null);
  const cloudReady = useRef(false);

  /* ---------------- toasts ---------------- */
  const toast = useCallback((msg: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  /* ---------------- persistence ---------------- */
  const persistNow = useCallback(() => {
    clearTimeout(saveTimer.current);
    const r = saveDB(dbRef.current);
    if (r.ok) { setLastSaved(Date.now()); setStorageError(null); }
    else { setStorageError(r.error || 'Save failed'); toast(r.error || 'Could not save to this device.', 'error'); }
  }, [toast]);
  const scheduleSave = useCallback(() => { clearTimeout(saveTimer.current); saveTimer.current = setTimeout(persistNow, 250); }, [persistNow]);

  /* ---------------- cloud outbox ---------------- */
  const flush = useCallback(async () => {
    if (!supabase || flushing.current || !cloudReady.current || typeof navigator === 'undefined' || !navigator.onLine) return;
    flushing.current = true; setSync((s) => ({ ...s, syncing: true }));
    try {
      const r = await flushOutbox();
      setSync({ pending: r.left, syncing: false, lastSync: r.error ? 0 : Date.now(), error: r.error || null });
      if (r.rejected) toast(`${r.rejected} change(s) were rejected by the server (insufficient role).`, 'error');
    } catch (e: any) { setSync((s) => ({ ...s, syncing: false, error: String(e?.message || e) })); }
    flushing.current = false;
  }, [toast]);
  const scheduleFlush = useCallback(() => { clearTimeout(flushTimer.current); flushTimer.current = setTimeout(flush, 1200); }, [flush]);

  /* ---------------- commit + audit ---------------- */
  const commit = useCallback((fn: (d: DB) => DB, ops: Op[] = []) => {
    const next = fn(dbRef.current);
    dbRef.current = next; setDb(next); scheduleSave();
    if (ops.length && supabase) { enqueue(ops); setSync((s) => ({ ...s, pending: readOutbox().length })); scheduleFlush(); }
  }, [scheduleSave, scheduleFlush]);

  const record = useCallback((d: DB, a: { action: string; entity: string; entityId?: string; summary: string; before?: any; after?: any }) => {
    const s = sessionRef.current; const ts = new Date().toISOString();
    const last = d.audit[d.audit.length - 1];
    const base = { id: uid(), ts, actor: s.name || 'Unknown', role: s.role, action: a.action, entity: a.entity, entityId: a.entityId, summary: a.summary, before: a.before, after: a.after, prevHash: last ? last.hash : 'GENESIS' };
    const entry: AuditEntry = { ...base, hash: entryHash(base as any) };
    const act: ActivityEntry = { id: uid(), ts, actor: base.actor, role: s.role, type: a.action, message: a.summary };
    return { db: { ...d, audit: trim([...d.audit, entry], AUDIT_CAP), activity: trim([...d.activity, act], ACT_CAP) }, ops: [{ k: 'audit', rec: entry }, { k: 'activity', rec: act }] as Op[] };
  }, []);

  const logAudit = useCallback((action: string, entity: string, summary: string, extra?: { before?: any; after?: any; entityId?: string }) => {
    let ops: Op[] = [];
    commit((d) => { const r = record(d, { action, entity, summary, ...extra }); ops = r.ops; return r.db; }, []);
    if (ops.length) { enqueue(ops); scheduleFlush(); }
  }, [commit, record, scheduleFlush]);

  const logActivity = useCallback((type: string, message: string) => {
    const s = sessionRef.current;
    const act: ActivityEntry = { id: uid(), ts: new Date().toISOString(), actor: s.name || 'Unknown', role: s.role, type, message };
    commit((d) => ({ ...d, activity: trim([...d.activity, act], ACT_CAP) }), [{ k: 'activity', rec: act }]);
  }, [commit]);

  const addEvent = useCallback((severity: SysNotice['severity'], title: string, detail: string) => {
    commit((d) => ({ ...d, sysNotices: [{ id: uid(), ts: new Date().toISOString(), severity, title, detail }, ...d.sysNotices].slice(0, 50) }));
  }, [commit]);

  /* ---------------- permissions ---------------- */
  const can = useCallback((a: Action, c?: Collection) => canDo(sessionRef.current.role, a, c), []);
  const canRender = useCallback((a: Action, c?: Collection) => canDo(session.role, a, c), [session.role]);
  const deny = useCallback((a: Action, c?: Collection) => {
    toast(`Your role (${roleLabel(sessionRef.current.role)}) is not allowed to ${a}${c ? ' ' + COLLECTION_LABEL[c].toLowerCase() + 's' : ''}.`, 'error');
    logAudit('access_denied', c || 'system', `Blocked: ${roleLabel(sessionRef.current.role)} attempted to ${a}${c ? ' ' + c : ''}`);
    return false;
  }, [toast, logAudit]);

  /* ---------------- CRUD ---------------- */
  const create = useCallback((c: Collection, rec: any) => {
    if (!can('create', c)) { deny('create', c); return null; }
    const row = { ...rec, id: uid() };
    commit((d) => { const r = record({ ...d, [c]: [row, ...(d[c] as any[])] } as DB, { action: 'create', entity: c, entityId: row.id, summary: `Created ${COLLECTION_LABEL[c]} ${identOf(c, row)}`, after: row }); return r.db; },
      [{ k: 'upsert', coll: c, id: row.id, rec: row }]);
    // audit ops are queued separately because record() ops are produced inside commit's reducer
    queueAuditOps();
    return row;
  }, [can, deny, commit, record]); // eslint-disable-line

  /** Audit/activity entries created inside reducers are re-read from the tail of the DB and queued. */
  const queueAuditOps = () => {
    if (!supabase) return;
    const d = dbRef.current; const a = d.audit[d.audit.length - 1]; const x = d.activity[d.activity.length - 1];
    const ops: Op[] = []; if (a) ops.push({ k: 'audit', rec: a }); if (x) ops.push({ k: 'activity', rec: x });
    enqueue(ops); setSync((s) => ({ ...s, pending: readOutbox().length })); scheduleFlush();
  };

  const update = useCallback((c: Collection, id: string, patch: any) => {
    if (!can('edit', c)) { deny('edit', c); return false; }
    const before = (dbRef.current[c] as any[]).find((r) => r.id === id);
    if (!before) return false;
    const after = { ...before, ...patch, id };
    const keys = changedKeys(before, after);
    if (!keys.length) return true;
    commit((d) => record({ ...d, [c]: (d[c] as any[]).map((r) => (r.id === id ? after : r)) } as DB, { action: 'update', entity: c, entityId: id, summary: `Updated ${COLLECTION_LABEL[c]} ${identOf(c, after)} (${keys.join(', ')})`, before: pick(before, keys), after: pick(after, keys) }).db,
      [{ k: 'upsert', coll: c, id, rec: after }]);
    queueAuditOps();
    return true;
  }, [can, deny, commit, record]); // eslint-disable-line

  const remove = useCallback((c: Collection, id: string) => {
    if (!can('delete', c)) { deny('delete', c); return false; }
    const before = (dbRef.current[c] as any[]).find((r) => r.id === id);
    if (!before) return false;
    commit((d) => record({ ...d, [c]: (d[c] as any[]).filter((r) => r.id !== id) } as DB, { action: 'delete', entity: c, entityId: id, summary: `Deleted ${COLLECTION_LABEL[c]} ${identOf(c, before)}`, before }).db,
      [{ k: 'delete', coll: c, id }]);
    queueAuditOps();
    return true;
  }, [can, deny, commit, record]); // eslint-disable-line

  /* ---------------- session / roles ---------------- */
  const setSession = useCallback((s: Session) => {
    sessionRef.current = s; setSessionState(s);
    if (s.source === 'supabase') cloudReady.current = true;
    else { try { localStorage.setItem(SESSION_KEY, JSON.stringify({ name: s.name, role: s.role })); } catch { /* ignore */ } }
  }, []);

  const switchRole = useCallback((r: Role) => {
    if (sessionRef.current.source !== 'demo') return;
    const from = sessionRef.current.role;
    if (from === r) return;
    logAudit('role_switch', 'session', `Demo role changed from ${roleLabel(from)} to ${roleLabel(r)}`, { before: { role: from }, after: { role: r } });
    setSession({ ...sessionRef.current, role: r });
    toast(`Now acting as ${roleLabel(r)}`, 'info');
  }, [logAudit, setSession, toast]);

  /* ---------------- replace / import / reset ---------------- */
  /** Replaces business data but never overwrites this device's audit trail, activity log or notices. */
  const replaceDb = useCallback((incoming: DB, auditAction: string, summary: string, queue = true) => {
    const cur = dbRef.current;
    const merged: DB = { ...incoming, audit: cur.audit, activity: cur.activity, sysNotices: cur.sysNotices, readIds: cur.readIds };
    const ops = queue ? diffOps(cur, merged) : [];
    commit((d) => record(merged, { action: auditAction, entity: 'database', summary, after: Object.fromEntries(COLLECTIONS.map((k) => [k, merged[k].length])) }).db, ops);
    queueAuditOps();
  }, [commit, record]); // eslint-disable-line

  const mergeDb = (cur: DB, inc: DB): DB => {
    const out: any = { ...cur };
    for (const c of COLLECTIONS) { const m = new Map<string, any>((cur[c] as any[]).map((r) => [r.id, r])); (inc[c] as any[]).forEach((r) => m.set(r.id, r)); out[c] = [...m.values()]; }
    if (inc.kpiHistory.length) out.kpiHistory = inc.kpiHistory;
    return out as DB;
  };

  const refreshBackups = useCallback(async () => { setBackups(await listBackups()); }, []);
  const makeBackupInternal = useCallback(async (label: string, auto: boolean) => {
    try { await saveBackup(dbRef.current, label, sessionRef.current.name || 'System', auto); await refreshBackups(); return true; } catch { return false; }
  }, [refreshBackups]);
  const makeBackup = useCallback(async (label: string) => {
    if (!can('backup')) { deny('backup'); return false; }
    const ok = await makeBackupInternal(label, false);
    if (ok) { logAudit('backup', 'database', `Created local backup "${label}"`); toast('Backup saved on this device.', 'success'); } else toast('Backup failed (storage unavailable).', 'error');
    return ok;
  }, [can, deny, makeBackupInternal, logAudit, toast]);

  const applyImport = useCallback((incoming: DB, mode: 'replace' | 'merge', label: string) => {
    if (!can('import')) { deny('import'); return false; }
    makeBackupInternal('Automatic safety backup before import', true);
    const next = mode === 'merge' ? mergeDb(dbRef.current, incoming) : incoming;
    replaceDb(next, 'import', `Imported database (${mode}) from ${label}`);
    addEvent('info', 'Database imported', `${label} - mode: ${mode}. A safety backup was created first.`);
    toast('Import complete. A safety backup was created first.', 'success');
    return true;
  }, [can, deny, makeBackupInternal, replaceDb, addEvent, toast]);

  const restoreBackup = useCallback(async (id: string) => {
    if (!can('import')) { deny('import'); return false; }
    const json = await getBackup(id);
    const p = json ? parseImport(json) : null;
    if (!p || !p.ok) { toast(p && !p.ok ? p.error : 'Backup not found.', 'error'); return false; }
    if (p.checksum === 'mismatch') { toast('Backup failed its integrity check and was not restored.', 'error'); return false; }
    await makeBackupInternal('Automatic safety backup before restore', true);
    replaceDb(p.db, 'restore', `Restored local backup from ${p.meta?.exportedAt || id}`);
    addEvent('info', 'Backup restored', `Backup from ${p.meta?.exportedAt || id} was restored.`);
    toast('Backup restored.', 'success');
    return true;
  }, [can, deny, makeBackupInternal, replaceDb, addEvent, toast]);

  const removeBackup = useCallback(async (id: string) => {
    if (!can('backup')) { deny('backup'); return; }
    await deleteBackup(id); await refreshBackups(); logAudit('backup_delete', 'database', 'Deleted a local backup');
  }, [can, deny, refreshBackups, logAudit]);

  const exportDb = useCallback(() => {
    if (!can('export')) { deny('export'); return; }
    const env = makeEnvelope(dbRef.current, sessionRef.current.name || 'Unknown');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    downloadFile(`it-command-center-${stamp}.json`, JSON.stringify(env, null, 2), 'application/json');
    logAudit('export', 'database', `Exported full database to JSON (checksum ${env.meta.checksum.slice(0, 12)}...)`);
  }, [can, deny, logAudit]);

  const resetDb = useCallback((kind: 'sample' | 'empty') => {
    if (!can('resetData')) { deny('resetData'); return false; }
    makeBackupInternal('Automatic safety backup before reset', true);
    const next = kind === 'sample' ? buildSeed() : emptyDB();
    replaceDb(next, 'reset', kind === 'sample' ? 'Database reset to sample data' : 'Database cleared (all business records deleted)');
    toast(kind === 'sample' ? 'Sample data restored.' : 'Database cleared.', 'success');
    return true;
  }, [can, deny, makeBackupInternal, replaceDb, toast]);

  /* ---------------- cloud ---------------- */
  const pullFromCloud = useCallback(async () => {
    const r = await pullAll();
    if (!r.data) { toast(r.error || 'Cloud pull failed.', 'error'); return false; }
    const d = r.data as any;
    const next: DB = { ...dbRef.current };
    COLLECTIONS.forEach((c) => { (next as any)[c] = d[c] || []; });
    replaceDb(next, 'cloud_pull', 'Pulled latest data from Supabase', false);
    try { localStorage.setItem(CLOUD_INIT_KEY, '1'); } catch { /* ignore */ }
    toast('Data refreshed from Supabase.', 'success');
    return true;
  }, [replaceDb, toast]);

  const syncNow = useCallback(async () => { await flush(); }, [flush]);

  /* ---------------- notifications ---------------- */
  const notices: Notice[] = useMemo(() => {
    const read = new Set(db.readIds);
    const rank = { critical: 0, warning: 1, info: 2 } as const;
    const live: Notice[] = buildNotices(db).map((n) => ({ ...n, ts: '', read: read.has(n.id), live: true }));
    const ev: Notice[] = db.sysNotices.map((n) => ({ ...n, read: read.has(n.id), live: false }));
    return [...live, ...ev].sort((a, b) => rank[a.severity] - rank[b.severity] || b.ts.localeCompare(a.ts));
  }, [db]);
  const unread = notices.filter((n) => !n.read).length;
  const markRead = useCallback((id: string) => commit((d) => (d.readIds.includes(id) ? d : { ...d, readIds: [...d.readIds, id].slice(-500) })), [commit]);
  const markAllRead = useCallback(() => commit((d) => ({ ...d, readIds: [...new Set([...d.readIds, ...notices.map((n) => n.id)])].slice(-500) })), [commit, notices]);
  const setDesktopNotify = useCallback((v: boolean) => { setDesktopNotifyState(v); try { localStorage.setItem(NOTIFY_KEY, v ? '1' : '0'); } catch { /* ignore */ } }, []);

  // Desktop / push-style alerts for NEW critical items only (never on first load).
  useEffect(() => {
    if (!ready) return;
    const ids = new Set(notices.map((n) => n.id));
    if (seen.current && desktopNotify) notices.filter((n) => n.severity === 'critical' && !n.read && !seen.current!.has(n.id)).slice(0, 3).forEach((n) => pwa.notify(n.title, n.detail, n.id));
    seen.current = ids;
  }, [notices, ready, desktopNotify]); // eslint-disable-line

  /* ---------------- boot ---------------- */
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); if (s && !SUPABASE_ENABLED && ['it_manager', 'it_supervisor', 'it_engineer', 'auditor'].includes(s.role)) { const ns = { ...DEMO_SESSION, name: s.name || DEMO_SESSION.name, role: s.role }; sessionRef.current = ns; setSessionState(ns); } } catch { /* ignore */ }
    try { setDesktopNotifyState(localStorage.getItem(NOTIFY_KEY) === '1'); } catch { /* ignore */ }
    const r = loadDB();
    dbRef.current = r.db; setDb(r.db); setReady(true);
    if (r.source === 'seed') { setTimeout(() => { persistNow(); logActivity('system', 'Database initialised with sample data'); }, 0); }
    r.notes.forEach((n) => setTimeout(() => toast(n, 'info'), 400));
    setSync((s) => ({ ...s, pending: readOutbox().length }));
    refreshBackups();
    const onStorage = (e: StorageEvent) => { // another tab changed the data: adopt it
      if (e.key !== KEY || !e.newValue) return;
      try { const x = loadDB(); dbRef.current = x.db; setDb(x.db); } catch { /* ignore */ }
    };
    const onHide = () => { if (document.visibilityState === 'hidden') persistNow(); };
    window.addEventListener('storage', onStorage); window.addEventListener('pagehide', persistNow); document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('pagehide', persistNow); document.removeEventListener('visibilitychange', onHide); };
  }, []); // eslint-disable-line

  // Automatic daily local backup (kept while the app is open; 10 newest automatic snapshots are retained).
  useEffect(() => {
    if (!ready) return;
    const run = async () => {
      const l = await listBackups();
      const last = l.find((b) => b.auto && b.label.startsWith('Automatic daily'));
      if (!last || Date.now() - new Date(last.ts).getTime() > 24 * 3600 * 1000) await makeBackupInternal('Automatic daily backup', true);
    };
    const t = setTimeout(run, 4000); const i = setInterval(run, 30 * 60 * 1000);
    return () => { clearTimeout(t); clearInterval(i); };
  }, [ready, makeBackupInternal]);

  // Cloud: first sign-in pulls server data; reconnecting flushes the outbox.
  useEffect(() => {
    if (!ready || !supabase || session.source !== 'supabase' || !session.name) return;
    cloudReady.current = true;
    (async () => { if (!localStorage.getItem(CLOUD_INIT_KEY) && navigator.onLine) await pullFromCloud(); flush(); })();
  }, [ready, session.name]); // eslint-disable-line
  useEffect(() => {
    if (!pwa.online) return;
    flush();
  }, [pwa.online]); // eslint-disable-line
  useEffect(() => { if (ready && !pwa.online) toast('You are offline. Changes are saved on this device and will sync later.', 'info'); }, [pwa.online]); // eslint-disable-line

  const kpis = useMemo(() => computeKpis(db), [db]);

  const value: Store = {
    db, ready, session, cloud: SUPABASE_ENABLED, online: pwa.online, setSession, switchRole, can: canRender,
    create, update, remove, logAudit, logActivity, toast, kpis, notices, unread, markRead, markAllRead, addEvent, desktopNotify, setDesktopNotify,
    backups, refreshBackups, makeBackup, restoreBackup, removeBackup, exportDb, applyImport, resetDb, storageError, lastSaved, sync, syncNow, pullFromCloud,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`pointer-events-auto glass animate-fadeUp px-4 py-3 text-sm shadow-xl ${t.kind === 'error' ? '!border-danger/60' : t.kind === 'success' ? '!border-success/60' : ''}`}>
            <span className={t.kind === 'error' ? 'text-danger' : t.kind === 'success' ? 'text-success' : 'text-accent'}>●</span> {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
