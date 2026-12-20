'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Check, Cloud, Database, Download, HardDrive, Minus, Moon, RefreshCw, Settings, Smartphone, Sun, Trash2, Upload, Users } from 'lucide-react';
import { useStore } from '@/lib/store';
import { usePwa } from '@/lib/pwa';
import { useTheme } from '@/components/Theme';
import { InstallButton } from '@/components/InstallButton';
import { ACTION_LABEL, can as canRole, type Action } from '@/lib/rbac';
import { COLLECTIONS, COLLECTION_LABEL, ROLES, roleLabel, type Role } from '@/lib/types';
import { getBackup, parseImport, storageEstimate, type ParsedImport } from '@/lib/storage';
import { listProfiles, setProfileRole, supabase } from '@/lib/sync';
import { SUPABASE_ENABLED } from '@/lib/config';
import { downloadFile, fmtDateTime } from '@/lib/utils';
import { Badge, Button, Card, Confirm, Field, Modal, Page, PageHeader, SectionTitle } from '@/components/ui';

const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function SettingsPage() {
  const s = useStore();
  const { session, db, can, cloud, logAudit, toast } = s;
  const pwa = usePwa();
  const { theme, toggle } = useTheme();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<{ name: string; parsed: ParsedImport } | null>(null);
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [label, setLabel] = useState('');
  const [restoreId, setRestoreId] = useState<string | null>(null);
  const [reset, setReset] = useState<'sample' | 'empty' | null>(null);
  const [typed, setTyped] = useState('');
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null);
  const [team, setTeam] = useState<{ id: string; full_name: string; email: string; role: Role }[]>([]);

  useEffect(() => { storageEstimate().then(setEst); }, [s.lastSaved]);
  useEffect(() => { s.refreshBackups(); }, []); // eslint-disable-line
  useEffect(() => { if (cloud && can('manageSettings')) listProfiles().then(setTeam); }, [cloud, session.role]); // eslint-disable-line

  const onFile = async (f?: File | null) => {
    if (!f) return;
    const parsed = parseImport(await f.text());
    setMode('replace'); setImp({ name: f.name, parsed });
    if (fileRef.current) fileRef.current.value = '';
  };
  const confirmImport = () => { if (imp?.parsed.ok && s.applyImport(imp.parsed.db, mode, imp.name)) setImp(null); };
  const dlBackup = async (id: string, name: string) => { const j = await getBackup(id); if (j) { downloadFile(`backup-${name}.json`, j, 'application/json'); logAudit('export', 'database', `Downloaded local backup ${name}`); } };
  const changeRole = async (id: string, name: string, role: Role) => {
    const err = await setProfileRole(id, role);
    if (err) { toast(err, 'error'); return; }
    setTeam((t) => t.map((p) => (p.id === id ? { ...p, role } : p)));
    logAudit('role_change', 'profiles', `Changed role of ${name} to ${roleLabel(role)}`, { after: { id, role } });
    toast('Role updated.', 'success');
  };
  const pct = est && est.quota ? Math.min(100, (est.usage / est.quota) * 100) : 0;

  return (
    <Page className="max-w-6xl">
      <PageHeader eyebrow="Administration" title="Settings" icon={Settings} subtitle="Access control, offline & install, backups, import / export and cloud sync." />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* profile & roles */}
        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="Role-Based Access" subtitle={cloud ? 'Your role comes from the server and is enforced by database policies.' : 'Demo mode: switch roles from the profile menu to preview each permission set. Roles are simulated on this device.'} />
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm"><span>Signed in as <b>{session.name}</b></span><Badge tone="info">{roleLabel(session.role)}</Badge></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
            <thead><tr className="border-b border-fg/10 text-left text-xs text-muted"><th className="py-2 pr-3">Permission</th>{ROLES.map((r) => <th key={r.id} className={`px-2 py-2 text-center ${r.id === session.role ? 'text-accent' : ''}`}>{r.label}</th>)}</tr></thead>
            <tbody>{(Object.keys(ACTION_LABEL) as Action[]).map((a) => <tr key={a} className="border-b border-fg/5"><td className="py-2 pr-3">{ACTION_LABEL[a]}</td>{ROLES.map((r) => <td key={r.id} className="px-2 py-2 text-center">{canRole(r.id, a) ? <Check className="mx-auto h-4 w-4 text-success" aria-label="Allowed" /> : <Minus className="mx-auto h-4 w-4 text-muted/50" aria-label="Not allowed" />}</td>)}</tr>)}</tbody>
          </table></div>
          <p className="mt-3 text-xs text-muted">IT Support Engineers can create and edit tickets, RCAs, assets, maintenance and on/offboarding, but not vendors or the roadmap, and cannot delete anything.</p>
        </Card>

        {cloud && can('manageSettings') && (
          <Card className="p-5 lg:col-span-2">
            <SectionTitle title="Team & roles" subtitle="New users start as Read Only Auditor (least privilege). Promote them here." />
            <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{team.map((p) => <tr key={p.id} className="border-b border-fg/5"><td className="py-2"><b>{p.full_name || p.email}</b><div className="text-xs text-muted">{p.email}</div></td><td className="py-2 text-right"><select className="field !w-auto" aria-label={`Role for ${p.email}`} value={p.role} onChange={(e) => changeRole(p.id, p.full_name || p.email, e.target.value as Role)}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></td></tr>)}</tbody></table></div>
            {!team.length && <p className="flex items-center gap-2 text-sm text-muted"><Users className="h-4 w-4" /> No profiles loaded.</p>}
          </Card>
        )}

        {/* PWA */}
        <Card className="p-5">
          <SectionTitle title="Install & offline" />
          <ul className="mb-4 space-y-2 text-sm">
            <li className="flex justify-between"><span>Connection</span><Badge tone={pwa.online ? 'success' : 'warning'}>{pwa.online ? 'Online' : 'Offline'}</Badge></li>
            <li className="flex justify-between"><span>Installed as app</span><Badge tone={pwa.installed ? 'success' : 'neutral'}>{pwa.installed ? 'Yes' : 'No'}</Badge></li>
            <li className="flex justify-between"><span>Offline cache (service worker)</span><Badge tone={pwa.swReady ? 'success' : 'warning'}>{pwa.swReady ? 'Ready' : process.env.NODE_ENV === 'production' ? 'Not active yet' : 'Disabled in dev'}</Badge></li>
            <li className="flex justify-between"><span>Theme</span><Button size="sm" onClick={toggle}>{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {theme === 'dark' ? 'Light' : 'Dark'} mode</Button></li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <InstallButton always />
            <Button onClick={async () => { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); toast('Checked for updates.', 'info'); }}><RefreshCw className="h-4 w-4" /> Check for updates</Button>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs text-muted"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> Open the app once online so every page is cached, then it runs fully offline.</p>
        </Card>

        {/* storage */}
        <Card className="p-5">
          <SectionTitle title="Local storage" />
          <ul className="mb-3 space-y-2 text-sm">
            <li className="flex justify-between"><span>Last saved</span><span className="text-muted">{s.lastSaved ? fmtDateTime(new Date(s.lastSaved).toISOString()) : 'Auto-saves on every change'}</span></li>
            <li className="flex justify-between"><span>Records</span><span className="text-muted">{COLLECTIONS.reduce((n, c) => n + db[c].length, 0)} · {db.audit.length} audit entries</span></li>
            <li className="flex justify-between"><span>Browser storage used</span><span className="text-muted">{est ? `${kb(est.usage)} of ${kb(est.quota)}` : 'n/a'}</span></li>
          </ul>
          <div className="h-2 overflow-hidden rounded-full bg-fg/10"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(1, pct)}%` }} /></div>
          {s.storageError && <p className="mt-3 text-sm text-danger" role="alert">{s.storageError}</p>}
          <p className="mt-3 flex items-start gap-2 text-xs text-muted"><HardDrive className="mt-0.5 h-4 w-4 shrink-0" /> Clearing browser data deletes local records. Export a JSON backup regularly if you are not using cloud sync.</p>
        </Card>

        {/* data management */}
        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="Export / Import database (JSON)" subtitle="Full-fidelity, checksummed backup file. The audit trail is included in exports but is never overwritten by an import." />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={s.exportDb} disabled={!can('export')}><Download className="h-4 w-4" /> Export database</Button>
            <Button onClick={() => fileRef.current?.click()} disabled={!can('import')}><Upload className="h-4 w-4" /> Import database…</Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" aria-label="Choose JSON file to import" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
          {!can('import') && <p className="mt-2 text-xs text-muted">Importing requires the IT Supervisor or IT Manager role.</p>}

          <h3 className="mb-2 mt-6 font-semibold">Local backups</h3>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <input className="field !w-auto min-w-[200px]" placeholder="Backup label (optional)" aria-label="Backup label" value={label} onChange={(e) => setLabel(e.target.value)} disabled={!can('backup')} />
            <Button onClick={async () => { await s.makeBackup(label.trim() || 'Manual backup'); setLabel(''); }} disabled={!can('backup')}><Database className="h-4 w-4" /> Back up now</Button>
            <span className="text-xs text-muted">An automatic backup runs daily; the 10 newest automatic backups are kept.</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-fg/10"><table className="w-full min-w-[560px] text-sm">
            <tbody>{s.backups.map((b) => (
              <tr key={b.id} className="border-b border-fg/5">
                <td className="p-3"><div className="font-medium">{b.label}</div><div className="text-xs text-muted">{fmtDateTime(b.ts)} · {b.by} · {kb(b.size)}</div></td>
                <td className="p-3"><Badge tone={b.auto ? 'neutral' : 'info'}>{b.auto ? 'auto' : 'manual'}</Badge></td>
                <td className="whitespace-nowrap p-3 text-right">
                  <Button size="sm" variant="ghost" onClick={() => dlBackup(b.id, b.ts.slice(0, 16).replace(/[:T]/g, '-'))} aria-label="Download backup"><Download className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => setRestoreId(b.id)} disabled={!can('import')}>Restore</Button>
                  <Button size="sm" variant="ghost" onClick={() => s.removeBackup(b.id)} disabled={!can('backup')} aria-label="Delete backup" className="hover:!text-danger"><Trash2 className="h-4 w-4" /></Button>
                </td>
              </tr>))}
            </tbody></table>{!s.backups.length && <p className="p-4 text-sm text-muted">No local backups yet.</p>}</div>
        </Card>

        {/* cloud */}
        <Card className="p-5 lg:col-span-2">
          <SectionTitle title="Cloud sync (Supabase)" />
          {!SUPABASE_ENABLED ? (
            <div className="text-sm text-muted"><p><b className="text-fg">Demo / local mode.</b> All data lives on this device. To enable multi-user sync, real sign-in and server-enforced roles, add <code className="rounded bg-fg/10 px-1">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="rounded bg-fg/10 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in your host settings, run <code className="rounded bg-fg/10 px-1">supabase/schema.sql</code>, and redeploy. See the README.</p></div>
          ) : (
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <Cloud className={`h-5 w-5 ${s.sync.error ? 'text-danger' : 'text-success'}`} />
              <span>{s.sync.pending ? `${s.sync.pending} change(s) waiting to sync` : 'All changes synced'}{s.sync.lastSync ? ` · last ${fmtDateTime(new Date(s.sync.lastSync).toISOString())}` : ''}</span>
              {s.sync.error && <span className="text-danger">{s.sync.error}</span>}
              <div className="ml-auto flex gap-2"><Button onClick={s.syncNow} loading={s.sync.syncing} disabled={!pwa.online}><RefreshCw className="h-4 w-4" /> Sync now</Button><Button onClick={s.pullFromCloud} disabled={!pwa.online || s.sync.pending > 0} title={s.sync.pending ? 'Sync pending changes first' : ''}>Refresh from cloud</Button></div>
            </div>
          )}
        </Card>

        {/* danger */}
        {can('resetData') && (
          <Card className="border-danger/40 p-5 lg:col-span-2">
            <SectionTitle title="Danger zone" subtitle="A safety backup is created automatically before either action. Both are recorded in the audit trail." />
            <div className="flex flex-wrap gap-2"><Button onClick={() => { setTyped(''); setReset('sample'); }}>Reset to sample data</Button><Button variant="danger" onClick={() => { setTyped(''); setReset('empty'); }}><Trash2 className="h-4 w-4" /> Clear all data</Button></div>
          </Card>
        )}
      </div>
      <p className="mt-8 text-center text-xs text-muted">Ultimate IT Supervisor Command Center v1.0 · {SUPABASE_ENABLED ? 'Supabase connected' : 'Local mode'}</p>

      {/* import preview */}
      <Modal open={!!imp} onClose={() => setImp(null)} title="Import database" subtitle={imp?.name} size="md"
        footer={<><Button variant="ghost" onClick={() => setImp(null)}>Cancel</Button><Button variant="primary" onClick={confirmImport} disabled={!imp?.parsed.ok || (imp.parsed.ok && imp.parsed.checksum === 'mismatch')}>{mode === 'replace' ? 'Replace data' : 'Merge data'}</Button></>}>
        {imp && (imp.parsed.ok ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone={imp.parsed.checksum === 'valid' ? 'success' : imp.parsed.checksum === 'mismatch' ? 'danger' : 'warning'}>Checksum: {imp.parsed.checksum}</Badge>
              {imp.parsed.meta && <Badge>Exported {fmtDateTime(imp.parsed.meta.exportedAt)} by {imp.parsed.meta.exportedBy}</Badge>}
            </div>
            {imp.parsed.checksum === 'mismatch' && <p className="text-danger" role="alert">The file content does not match its checksum. It was modified or corrupted, so it cannot be imported.</p>}
            {imp.parsed.warnings.map((w, i) => <p key={i} className="text-warning">⚠ {w}</p>)}
            <table className="w-full text-xs"><thead><tr className="border-b border-fg/10 text-left text-muted"><th className="py-1">Collection</th><th>In file</th><th>On this device</th></tr></thead><tbody>{COLLECTIONS.map((c) => <tr key={c} className="border-b border-fg/5"><td className="py-1">{COLLECTION_LABEL[c]}s</td><td>{(imp.parsed as any).db[c].length}</td><td className="text-muted">{db[c].length}</td></tr>)}</tbody></table>
            <fieldset className="space-y-2"><legend className="mb-1 text-xs font-semibold text-muted">Import mode</legend>
              {([['replace', 'Replace', 'Overwrite all business records with the file (recommended for restoring).'], ['merge', 'Merge', 'Add new records and update matching ones; keep everything else.']] as const).map(([v, t, d]) => (
                <label key={v} className="flex cursor-pointer items-start gap-3 rounded-xl border border-fg/10 p-3 has-[:checked]:border-primary"><input type="radio" name="mode" className="mt-1" checked={mode === v} onChange={() => setMode(v)} /><span><b>{t}</b><span className="block text-xs text-muted">{d}</span></span></label>
              ))}
            </fieldset>
            <p className="text-xs text-muted">A safety backup of your current data is created first.</p>
          </div>
        ) : <p className="text-sm text-danger" role="alert">{imp.parsed.error}</p>)}
      </Modal>

      <Confirm open={!!restoreId} onClose={() => setRestoreId(null)} title="Restore this backup?" confirmLabel="Restore" message="Current data will be replaced by the backup. A safety backup of the current data is created first." onConfirm={() => restoreId && s.restoreBackup(restoreId)} />

      <Modal open={!!reset} onClose={() => setReset(null)} size="sm" title={reset === 'empty' ? 'Clear all data?' : 'Reset to sample data?'}
        footer={<><Button variant="ghost" onClick={() => setReset(null)}>Cancel</Button><Button variant="danger" disabled={typed !== 'CONFIRM'} onClick={() => { if (reset) s.resetDb(reset); setReset(null); }}>Proceed</Button></>}>
        <p className="mb-3 text-sm text-muted">{reset === 'empty' ? 'All tickets, assets, vendors and other records will be deleted from this device' : 'All records will be replaced with the demo data set'}{cloud ? ' and synced to the server.' : '.'}</p>
        <Field label="Type CONFIRM to continue">{(id) => <input id={id} className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}</Field>
      </Modal>
    </Page>
  );
}
