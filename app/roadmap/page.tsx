'use client';
import React, { useState } from 'react';
import { Plus, Target, Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { todayStr, cn } from '@/lib/utils';
import { Badge, Button, Card, Confirm, Field, Modal, Page, PageHeader, Progress } from '@/components/ui';

const PHASES: { phase: 30 | 60 | 90; month: string; title: string; blurb: string; color: string }[] = [
  { phase: 30, month: 'Month 1', title: 'Learn Environment', blurb: 'Discover systems, people, vendors and pain points.', color: '#3B82F6' },
  { phase: 60, month: 'Month 2', title: 'Standardize Processes', blurb: 'Define SLAs, SOPs, RCA and maintenance cadence.', color: '#22D3EE' },
  { phase: 90, month: 'Month 3', title: 'Optimize KPIs', blurb: 'Drive SLA, CSAT, accuracy and automation targets.', color: '#10B981' },
];

function Ring({ value, size = 140, color = '#3B82F6', label }: { value: number; size?: number; color?: string; label: string }) {
  const r = size / 2 - 10, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${value}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="10" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .8s ease', filter: `drop-shadow(0 0 6px ${color}99)` }} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="fill-current text-2xl font-bold">{value}%</text>
    </svg>
  );
}

export default function RoadmapPage() {
  const { db, can, create, update, remove, session, toast } = useStore();
  const [adding, setAdding] = useState<30 | 60 | 90 | null>(null);
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('');
  const [del, setDel] = useState<any>(null);
  const [err, setErr] = useState('');
  const pct = (l: any[]) => (l.length ? Math.round((l.filter((x) => x.done).length / l.length) * 100) : 0);
  const total = pct(db.roadmap);
  const canEdit = can('edit', 'roadmap');

  const add = () => {
    if (!title.trim()) { setErr('Describe the task'); return; }
    if (create('roadmap', { phase: adding, title: title.trim(), owner: owner.trim() || session.name, done: false })) { setAdding(null); setTitle(''); setOwner(''); setErr(''); toast('Task added.', 'success'); }
  };

  return (
    <Page>
      <PageHeader eyebrow="Section 9" title="30-60-90 Day Improvement Plan" icon={Target} subtitle="Learn the environment, standardise processes, then optimise KPIs. Tick items off as you deliver them." />
      <Card className="mb-6 p-6">
        <div className="flex flex-wrap items-center gap-8">
          <Ring value={total} size={150} label="Overall progress" />
          <div className="min-w-[240px] flex-1">
            <h2 className="text-lg font-bold">Overall progress</h2><p className="mb-4 text-sm text-muted">{db.roadmap.filter((x) => x.done).length} of {db.roadmap.length} initiatives completed</p>
            <div className="space-y-3">{PHASES.map((p) => { const l = db.roadmap.filter((x) => x.phase === p.phase); return <div key={p.phase}><div className="mb-1 flex justify-between text-xs"><span className="font-semibold">{p.month} · {p.title}</span><span className="text-muted">{pct(l)}%</span></div><div className="h-2.5 overflow-hidden rounded-full bg-fg/10"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct(l)}%`, background: p.color, boxShadow: `0 0 10px ${p.color}aa` }} /></div></div>; })}</div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {PHASES.map((p) => {
          const l = db.roadmap.filter((x) => x.phase === p.phase);
          return (
            <Card key={p.phase} className="flex flex-col p-5">
              <div className="mb-1 flex items-center justify-between"><Badge tone="info">{p.month}</Badge><span className="text-sm font-bold" style={{ color: p.color }}>{pct(l)}%</span></div>
              <h2 className="text-lg font-bold">{p.title}</h2><p className="mb-3 text-xs text-muted">{p.blurb}</p>
              <Progress value={pct(l)} tone="info" className="mb-4" label={p.title} />
              <ul className="flex-1 space-y-2">
                {l.map((x) => (
                  <li key={x.id} className={cn('group flex items-start gap-3 rounded-xl border border-fg/10 bg-fg/[0.03] px-3 py-2.5 text-sm', x.done && 'border-success/30 bg-success/10')}>
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#10B981]" checked={x.done} disabled={!canEdit} aria-label={x.title}
                      onChange={() => update('roadmap', x.id, { done: !x.done, doneDate: !x.done ? todayStr() : undefined })} />
                    <span className="min-w-0 flex-1"><span className={cn('block', x.done && 'text-muted line-through')}>{x.title}</span><span className="text-[11px] text-muted">{x.owner}{x.done && x.doneDate ? ` · done ${x.doneDate}` : ''}</span></span>
                    {can('delete', 'roadmap') && <button className="text-muted opacity-0 transition hover:text-danger focus:opacity-100 group-hover:opacity-100" onClick={() => setDel(x)} aria-label={`Delete ${x.title}`}><Trash2 className="h-4 w-4" /></button>}
                  </li>
                ))}
                {!l.length && <li className="text-sm text-muted">No tasks yet.</li>}
              </ul>
              {can('create', 'roadmap') && <Button className="mt-4" size="sm" onClick={() => { setErr(''); setAdding(p.phase); }}><Plus className="h-4 w-4" /> Add task</Button>}
            </Card>
          );
        })}
      </div>
      {!canEdit && <p className="mt-4 text-center text-xs text-muted">Your role has read-only access to the roadmap.</p>}

      <Modal open={!!adding} onClose={() => setAdding(null)} size="sm" title="Add roadmap task" subtitle={PHASES.find((p) => p.phase === adding)?.month} footer={<><Button variant="ghost" onClick={() => setAdding(null)}>Cancel</Button><Button variant="primary" onClick={add}>Add task</Button></>}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add(); }} noValidate>
          <Field label="Task" required error={err}>{(id, inv) => <input id={id} aria-invalid={inv} className="field" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
          <Field label="Owner">{(id) => <input id={id} className="field" placeholder={session.name} value={owner} onChange={(e) => setOwner(e.target.value)} />}</Field>
        </form>
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} danger confirmLabel="Delete" title="Delete task?" message={del?.title} onConfirm={() => { if (del && remove('roadmap', del.id)) toast('Task deleted.', 'success'); }} />
    </Page>
  );
}
