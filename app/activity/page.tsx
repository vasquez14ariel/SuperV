'use client';
import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, CloudDownload, Download, ScrollText, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useStore } from '@/lib/store';
import { verifyChain } from '@/lib/audit';
import { roleLabel } from '@/lib/types';
import { supabase } from '@/lib/sync';
import { downloadFile, fmtDateTime, toCSV, todayStr, cn } from '@/lib/utils';
import { Badge, Button, Card, Empty, Page, PageHeader, Tabs, type Tone } from '@/components/ui';

const actionTone = (a: string): Tone => (({ create: 'success', update: 'info', delete: 'danger', access_denied: 'danger', import: 'warning', restore: 'warning', reset: 'danger', export: 'purple', role_switch: 'warning', login: 'success' }) as any)[a] || 'neutral';

export default function ActivityPage() {
  const { db, can, session, logAudit, toast, cloud } = useStore();
  const canAudit = can('viewAudit');
  const [tab, setTab] = useState<'activity' | 'audit'>('activity');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [verify, setVerify] = useState<ReturnType<typeof verifyChain> | null>(null);
  const [server, setServer] = useState<any[] | null>(null);
  const [limit, setLimit] = useState(100);

  const src = tab === 'audit' ? db.audit : db.activity;
  const types = useMemo(() => [...new Set(src.map((x: any) => (tab === 'audit' ? x.action : x.type)))].sort(), [src, tab]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return [...src].reverse().filter((x: any) => (!type || (tab === 'audit' ? x.action : x.type) === type) && (!s || `${x.actor} ${x.summary || x.message} ${x.entity || ''}`.toLowerCase().includes(s)));
  }, [src, q, type, tab]);

  const exportRows = () => {
    if (!can('export')) { toast('Your role cannot export data.', 'error'); return; }
    if (tab === 'audit') {
      downloadFile(`audit-trail-${todayStr()}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), exportedBy: session.name, chain: verifyChain(db.audit), entries: db.audit }, null, 2), 'application/json');
      logAudit('export', 'audit', `Exported audit trail (${db.audit.length} entries)`);
    } else {
      downloadFile(`activity-log-${todayStr()}.csv`, '﻿' + toCSV(db.activity, [{ key: 'ts', label: 'Time' }, { key: 'actor', label: 'User' }, { key: 'role', label: 'Role' }, { key: 'type', label: 'Type' }, { key: 'message', label: 'Event' }]), 'text/csv;charset=utf-8');
      logAudit('export', 'activity', `Exported activity log (${db.activity.length} entries)`);
    }
  };
  const runVerify = () => { const r = verifyChain(db.audit); setVerify(r); logAudit('verify', 'audit', r.ok ? `Audit chain verified: ${r.checked} entries intact` : `Audit chain verification FAILED at entry ${r.brokenAt}`); };
  const loadServer = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from('audit_log').select('ts, actor, role, action, entity, summary').order('ts', { ascending: false }).limit(300);
    if (error) toast(error.message, 'error'); else setServer(data || []);
  };

  return (
    <Page>
      <PageHeader eyebrow="Governance" title="Activity Logs & Audit Trail" icon={ScrollText} subtitle="Activity log: who did what, in plain language. Audit trail: append-only, hash-chained evidence with before/after values."
        actions={<><Tabs value={tab} onChange={setTab} tabs={[{ id: 'activity', label: 'Activity log', count: db.activity.length }, { id: 'audit', label: 'Audit trail', count: canAudit ? db.audit.length : undefined, disabled: !canAudit }]} /></>} />

      {tab === 'audit' && canAudit && (
        <Card className={cn('mb-4 flex flex-wrap items-center gap-4 p-4', verify && (verify.ok ? '!border-success/50' : '!border-danger/60'))}>
          {verify ? (verify.ok ? <ShieldCheck className="h-6 w-6 text-success" /> : <ShieldAlert className="h-6 w-6 text-danger" />) : <ShieldCheck className="h-6 w-6 text-accent" />}
          <div className="min-w-0 flex-1 text-sm">
            <b>{verify ? (verify.ok ? `Integrity verified: ${verify.checked} entries, chain unbroken` : `Tampering detected at entry #${(verify.brokenAt ?? 0) + 1}`) : 'Tamper-evident chain'}</b>
            <p className="text-xs text-muted">Each entry stores a SHA-256 hash of its content and the previous entry. Editing or deleting any entry breaks every hash after it.</p>
            {db.audit.length > 0 && <p className="mt-1 truncate font-mono text-[10px] text-muted">head: {db.audit[db.audit.length - 1].hash}</p>}
          </div>
          <Button onClick={runVerify}><CheckCircle2 className="h-4 w-4" /> Verify integrity</Button>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="search" className="field !w-auto min-w-[220px] flex-1 sm:max-w-sm" placeholder="Search user, event or module…" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field !w-auto" aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
        <div className="ml-auto flex gap-2">
          {tab === 'audit' && cloud && <Button onClick={loadServer}><CloudDownload className="h-4 w-4" /> Server log</Button>}
          <Button onClick={exportRows} disabled={!can('export')}><Download className="h-4 w-4" /> Export {tab === 'audit' ? 'JSON' : 'CSV'}</Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        {!rows.length ? <Empty icon={ScrollText} title="No entries">Nothing matches your filters yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-fg/10 bg-fg/[0.03]"><tr><th className="th">Time</th><th className="th">User</th><th className="th">{tab === 'audit' ? 'Action' : 'Type'}</th><th className="th">Event</th>{tab === 'audit' && <th className="th w-10"><span className="sr-only">Details</span></th>}</tr></thead>
              <tbody>
                {rows.slice(0, limit).map((x: any) => {
                  const isA = tab === 'audit'; const exp = open === x.id; const has = isA && (x.before || x.after);
                  return (
                    <React.Fragment key={x.id}>
                      <tr className={cn('border-b border-fg/5', has && 'cursor-pointer hover:bg-primary/5')} onClick={() => has && setOpen(exp ? null : x.id)}>
                        <td className="td whitespace-nowrap text-xs text-muted">{fmtDateTime(x.ts)}</td>
                        <td className="td"><div className="text-sm font-medium">{x.actor}</div><div className="text-[11px] text-muted">{roleLabel(x.role)}</div></td>
                        <td className="td"><Badge tone={actionTone(isA ? x.action : x.type)}>{isA ? x.action : x.type}</Badge></td>
                        <td className="td text-sm">{isA ? x.summary : x.message}</td>
                        {isA && <td className="td">{has ? (exp ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : null}</td>}
                      </tr>
                      {exp && (
                        <tr className="border-b border-fg/5 bg-fg/[0.03]"><td colSpan={5} className="px-4 py-3">
                          <div className="grid gap-3 text-xs md:grid-cols-2">
                            {(['before', 'after'] as const).map((k) => <div key={k}><div className="mb-1 font-semibold uppercase text-muted">{k}</div><pre className="max-h-56 overflow-auto rounded-lg bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-slate-200">{x[k] ? JSON.stringify(x[k], null, 2) : '—'}</pre></div>)}
                          </div>
                          <p className="mt-2 break-all font-mono text-[10px] text-muted">#{x.hash}</p>
                        </td></tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > limit && <div className="border-t border-fg/10 p-3 text-center"><Button variant="ghost" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit} remaining)</Button></div>}
      </Card>

      {server && tab === 'audit' && (
        <Card className="mt-6 overflow-hidden"><div className="border-b border-fg/10 px-4 py-3"><b>Server audit log</b> <span className="text-xs text-muted">(append-only in Supabase, enforced by the database)</span></div>
          <div className="max-h-96 overflow-auto"><table className="w-full"><tbody>{server.map((r, i) => <tr key={i} className="border-b border-fg/5 text-xs"><td className="td whitespace-nowrap text-muted">{fmtDateTime(r.ts)}</td><td className="td">{r.actor}</td><td className="td"><Badge tone={actionTone(r.action)}>{r.action}</Badge></td><td className="td">{r.summary}</td></tr>)}</tbody></table></div></Card>
      )}
      {!canAudit && <p className="mt-4 text-center text-xs text-muted">The audit trail is available to IT Managers, IT Supervisors and Read Only Auditors.</p>}
    </Page>
  );
}
