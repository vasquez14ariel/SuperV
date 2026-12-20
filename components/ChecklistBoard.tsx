'use client';
/** Shared board for employee onboarding and offboarding checklists with progress tracking and an auto-generated clearance report. */
import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileCheck2, Laptop, Plus, Printer, Trash2, UserPlus } from 'lucide-react';
import { useStore } from '@/lib/store';
import { checklistPct } from '@/lib/metrics';
import { DEPARTMENTS } from '@/lib/entities';
import { downloadFile, fmtDate, fmtDateTime, todayStr, cn } from '@/lib/utils';
import { Badge, Button, Card, Confirm, Empty, Field, Modal, PageHeader, Page, Progress, StatTile } from '@/components/ui';

interface Props { coll: 'onboarding' | 'offboarding'; items: string[]; title: string; subtitle: string; icon: any; dateLabel: string; singular: string }

export function ChecklistBoard({ coll, items, title, subtitle, icon, dateLabel, singular }: Props) {
  const { db, can, create, update, remove, toast, session, logAudit } = useStore();
  const list = db[coll];
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ employee: '', department: DEPARTMENTS[0], date: todayStr() });
  const [err, setErr] = useState('');
  const [del, setDel] = useState<any>(null);
  const [report, setReport] = useState(false);
  const off = coll === 'offboarding';

  useEffect(() => { if (!sel && list.length) setSel(list[0].id); if (sel && !list.find((r) => r.id === sel)) setSel(list[0]?.id ?? null); }, [list, sel]);
  const cur = list.find((r) => r.id === sel);
  const canEdit = can('edit', coll);
  const pctOf = (r: any) => checklistPct(r);
  const avg = list.length ? Math.round(list.reduce((s, r) => s + pctOf(r), 0) / list.length) : 0;
  const heldAssets = useMemo(() => (cur && off ? db.assets.filter((a) => a.assignedUser.trim().toLowerCase() === cur.employee.trim().toLowerCase() && a.status === 'Assigned') : []), [cur, db.assets, off]);

  const toggle = (k: string) => { if (cur && canEdit) update(coll, cur.id, { items: { ...cur.items, [k]: !cur.items[k] } }); };
  const markAll = () => { if (cur && canEdit) { update(coll, cur.id, { items: Object.fromEntries(items.map((k) => [k, true])) }); toast('All items marked complete.', 'success'); } };
  const add = () => {
    if (!form.employee.trim()) { setErr('Employee name is required'); return; }
    const r = create(coll, { employee: form.employee.trim(), department: form.department, date: form.date, items: Object.fromEntries(items.map((k) => [k, false])) });
    if (r) { setSel(r.id); setAdding(false); setForm({ employee: '', department: DEPARTMENTS[0], date: todayStr() }); setErr(''); toast(`${singular} started.`, 'success'); }
  };
  const returnAsset = (id: string) => { if (can('edit', 'assets')) { update('assets', id, { status: 'Available', assignedUser: '' }); toast('Asset returned to inventory.', 'success'); } else toast('Your role cannot edit assets.', 'error'); };

  const complete = cur ? pctOf(cur) === 100 : false;
  const cleared = complete && heldAssets.length === 0;
  const reportText = () => cur ? [
    'IT CLEARANCE REPORT', '====================', `Employee:   ${cur.employee}`, `Department: ${cur.department}`, `Last day:   ${fmtDate(cur.date)}`, `Generated:  ${fmtDateTime(new Date().toISOString())} by ${session.name}`, '',
    ...items.map((k) => `[${cur.items[k] ? 'X' : ' '}] ${k}`), '', `Assets still assigned: ${heldAssets.length ? heldAssets.map((a: any) => a.tag).join(', ') : 'none'}`,
    `Completion: ${pctOf(cur)}%`, `STATUS: ${cleared ? 'CLEARED' : 'NOT CLEARED'}`,
  ].join('\n') : '';

  return (
    <Page>
      <PageHeader eyebrow="People operations" title={title} subtitle={subtitle} icon={icon}
        actions={can('create', coll) && <Button variant="primary" onClick={() => { setErr(''); setAdding(true); }}><UserPlus className="h-4 w-4" /> Start {singular}</Button>} />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatTile label="In progress" value={list.filter((r) => pctOf(r) < 100).length} />
        <StatTile label="Completed" value={list.filter((r) => pctOf(r) === 100).length} tone="success" />
        <StatTile label="Average completion" value={`${avg}%`} tone={avg >= 80 ? 'success' : 'warning'} />
      </div>

      {!list.length ? <Card><Empty title={`No ${singular.toLowerCase()} records`}>Start one to track the checklist.</Empty></Card> : (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <div className="no-print space-y-3">
            {list.map((r) => (
              <button key={r.id} onClick={() => { setSel(r.id); setReport(false); }} aria-pressed={sel === r.id} className={cn('glass glass-hover block w-full p-4 text-left', sel === r.id && '!border-primary shadow-glow')}>
                <div className="flex items-center justify-between gap-2"><b>{r.employee}</b><Badge tone={pctOf(r) === 100 ? 'success' : 'info'}>{pctOf(r)}%</Badge></div>
                <div className="mt-0.5 text-xs text-muted">{r.department} · {dateLabel} {fmtDate(r.date)}</div>
                <Progress className="mt-3" value={pctOf(r)} tone={pctOf(r) === 100 ? 'success' : 'info'} label={`${r.employee} progress`} />
              </button>
            ))}
          </div>

          {cur && (
            <div className="space-y-6">
              <Card className="no-print p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-xl font-bold">{cur.employee}</h2><p className="text-sm text-muted">{cur.department} · {dateLabel} {fmtDate(cur.date)}</p></div>
                  <div className="flex flex-wrap gap-2">
                    {off && <Button onClick={() => { setReport(true); logAudit('report', coll, `Generated clearance report for ${cur.employee}`); }}><FileCheck2 className="h-4 w-4" /> Clearance report</Button>}
                    {canEdit && !complete && <Button onClick={markAll}>Mark all done</Button>}
                    {can('delete', coll) && <Button variant="ghost" onClick={() => setDel(cur)} className="hover:!text-danger" aria-label="Delete record"><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                </div>
                <div className="mb-5 flex items-center gap-4"><Progress className="h-3 flex-1" value={pctOf(cur)} tone={complete ? 'success' : 'info'} label="Completion" /><span className="text-2xl font-bold tabular-nums">{pctOf(cur)}%</span></div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {items.map((k) => (
                    <li key={k}>
                      <label className={cn('flex cursor-pointer items-center gap-3 rounded-xl border border-fg/10 bg-fg/[0.03] px-4 py-3 text-sm transition hover:border-primary/50', cur.items[k] && 'border-success/40 bg-success/10', !canEdit && 'cursor-not-allowed opacity-80')}>
                        <input type="checkbox" className="h-4 w-4 accent-[#10B981]" checked={!!cur.items[k]} disabled={!canEdit} onChange={() => toggle(k)} />
                        <span className={cn(cur.items[k] && 'text-muted line-through')}>{k}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </Card>

              {off && heldAssets.length > 0 && (
                <Card className="no-print border-warning/40 p-5">
                  <h3 className="mb-3 flex items-center gap-2 font-semibold text-warning"><Laptop className="h-5 w-5" /> Assets still assigned to {cur.employee}</h3>
                  <ul className="space-y-2">{heldAssets.map((a: any) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-fg/5 px-3 py-2 text-sm"><span><b>{a.tag}</b> · {a.brand} {a.model} · {a.type}</span><Button size="sm" onClick={() => returnAsset(a.id)} disabled={!can('edit', 'assets')}>Mark returned</Button></li>
                  ))}</ul>
                </Card>
              )}

              {off && report && (
                <Card className="print-area p-6">
                  <div className="mb-4 flex items-start justify-between gap-4 border-b border-fg/10 pb-4">
                    <div><div className="eyebrow">Ultimate IT Supervisor Command Center</div><h2 className="text-2xl font-bold">IT Clearance Report</h2><p className="text-sm text-muted">Generated {fmtDateTime(new Date().toISOString())} by {session.name}</p></div>
                    <Badge tone={cleared ? 'success' : 'danger'} className="!text-sm">{cleared ? 'CLEARED' : 'NOT CLEARED'}</Badge>
                  </div>
                  <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-xs text-muted">Employee</dt><dd className="font-semibold">{cur.employee}</dd></div><div><dt className="text-xs text-muted">Department</dt><dd className="font-semibold">{cur.department}</dd></div><div><dt className="text-xs text-muted">Last day</dt><dd className="font-semibold">{fmtDate(cur.date)}</dd></div></dl>
                  <table className="w-full text-sm"><tbody>{items.map((k) => <tr key={k} className="border-b border-fg/10"><td className="py-2">{k}</td><td className="py-2 text-right font-semibold">{cur.items[k] ? '✓ Completed' : '✗ Outstanding'}</td></tr>)}</tbody></table>
                  <p className="mt-4 text-sm"><b>Assets still assigned:</b> {heldAssets.length ? heldAssets.map((a: any) => `${a.tag} (${a.model})`).join(', ') : 'None'}</p>
                  <p className="mt-1 text-sm"><b>Checklist completion:</b> {pctOf(cur)}%</p>
                  <div className="mt-10 grid grid-cols-2 gap-10 text-xs text-muted"><div className="border-t border-fg/30 pt-1">IT Supervisor signature</div><div className="border-t border-fg/30 pt-1">HR representative signature</div></div>
                  <div className="no-print mt-6 flex flex-wrap gap-2">
                    <Button variant="primary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / Save as PDF</Button>
                    <Button onClick={() => downloadFile(`clearance-${cur.employee.replace(/\s+/g, '-').toLowerCase()}.txt`, reportText(), 'text/plain')}><Download className="h-4 w-4" /> Download .txt</Button>
                    <Button variant="ghost" onClick={() => setReport(false)}>Close report</Button>
                  </div>
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title={`Start ${singular}`} size="sm" footer={<><Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" onClick={add}><Plus className="h-4 w-4" /> Create</Button></>}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add(); }} noValidate>
          <Field label="Employee name" required error={err}>{(id, inv) => <input id={id} aria-invalid={inv} className="field" value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })} />}</Field>
          <Field label="Department">{(id) => <select id={id} className="field" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select>}</Field>
          <Field label={dateLabel}>{(id) => <input id={id} type="date" className="field" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />}</Field>
        </form>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Delete" title="Delete record?" message="The checklist record will be removed. This is logged in the audit trail." onConfirm={() => { if (del && remove(coll, del.id)) toast('Record deleted.', 'success'); }} />
    </Page>
  );
}
