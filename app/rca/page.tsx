'use client';
import React, { useMemo } from 'react';
import { SearchCheck } from 'lucide-react';
import { useStore } from '@/lib/store';
import { RCA_CATEGORIES, RCA_STATUSES } from '@/lib/entities';
import { countBy } from '@/lib/metrics';
import { fmtDate } from '@/lib/utils';
import { DataModule, type ColDef, type FieldDef, type FilterDef } from '@/components/DataModule';
import { Bars, ChartCard, Lines } from '@/components/Charts';
import { Badge, Page, PageHeader, StatTile, statusTone } from '@/components/ui';

const fields: FieldDef[] = [
  { key: 'incidentNumber', label: 'Incident Number', required: true, group: 'Incident', placeholder: 'INC-1005' },
  { key: 'date', label: 'Date', type: 'date', required: true },
  { key: 'system', label: 'System Affected', required: true },
  { key: 'affectedUsers', label: 'Affected Users', type: 'number', min: 0 },
  { key: 'impact', label: 'Business Impact', type: 'textarea', required: true },
  { key: 'why1', label: 'Why 1', required: true, full: true, group: '5-Why analysis', placeholder: 'Why did the incident happen?' },
  { key: 'why2', label: 'Why 2', full: true }, { key: 'why3', label: 'Why 3', full: true }, { key: 'why4', label: 'Why 4', full: true }, { key: 'why5', label: 'Why 5', full: true },
  { key: 'rootCause', label: 'Root Cause', type: 'textarea', required: true, group: 'Findings & actions' },
  { key: 'category', label: 'Root Cause Category', type: 'select', options: RCA_CATEGORIES, required: true },
  { key: 'corrective', label: 'Corrective Action', type: 'textarea', hint: 'Fix applied to restore service' },
  { key: 'preventive', label: 'Preventive Action', type: 'textarea', hint: 'Change that stops it recurring' },
  { key: 'lessons', label: 'Lessons Learned', type: 'textarea', full: true },
  { key: 'status', label: 'Status', type: 'select', options: RCA_STATUSES, required: true },
];
const columns: ColDef[] = [
  { key: 'incidentNumber', label: 'Incident', render: (r) => <span className="font-mono text-xs font-semibold text-accent">{r.incidentNumber}</span> },
  { key: 'system', label: 'System', render: (r) => <div><div className="font-medium">{r.system}</div><div className="max-w-xs truncate text-xs text-muted">{r.rootCause}</div></div> },
  { key: 'category', label: 'Category', render: (r) => <Badge tone="info">{r.category}</Badge> },
  { key: 'affectedUsers', label: 'Users', hide: 'md' },
  { key: 'date', label: 'Date', hide: 'sm', render: (r) => fmtDate(r.date) },
  { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
];
const filters: FilterDef[] = [{ key: 'status', label: 'Status', options: RCA_STATUSES }, { key: 'category', label: 'Category', options: RCA_CATEGORIES }];

export default function RcaPage() {
  const { db } = useStore();
  const d = useMemo(() => {
    const months: { month: string; Incidents: number; 'Users affected': number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - i);
      const key = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
      const inM = db.rcas.filter((r) => (r.date || '').startsWith(key));
      months.push({ month: x.toLocaleDateString(undefined, { month: 'short' }), Incidents: inM.length, 'Users affected': inM.reduce((s, r) => s + (r.affectedUsers || 0), 0) });
    }
    return { months, causes: countBy(db.rcas, (r) => r.category) };
  }, [db.rcas]);
  const open = db.rcas.filter((r) => r.status === 'Open').length;

  return (
    <Page>
      <PageHeader eyebrow="Section 4" title="Root Cause Analysis" icon={SearchCheck} subtitle="Document incidents with a 5-Why investigation, then track corrective and preventive actions to closure." />
      <div className="mb-6 grid gap-4 lg:grid-cols-4">
        <div className="grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1">
          <StatTile label="Open RCA" value={open} tone={open ? 'warning' : 'success'} /><StatTile label="In review" value={db.rcas.filter((r) => r.status === 'In Review').length} tone="info" />
          <StatTile label="Closed RCA" value={db.rcas.filter((r) => r.status === 'Closed').length} tone="success" />
        </div>
        <ChartCard className="lg:col-span-1" title="Top Root Causes" subtitle="By category" height={250}><Bars data={d.causes} xKey="name" colorByPoint series={[{ key: 'value', name: 'RCAs' }]} /></ChartCard>
        <ChartCard className="lg:col-span-2" title="Incident Trends" subtitle="RCA-documented incidents and users affected" height={250}><Lines data={d.months} xKey="month" series={[{ key: 'Incidents', name: 'Incidents', color: '#3B82F6' }, { key: 'Users affected', name: 'Users affected', color: '#F59E0B' }]} /></ChartCard>
      </div>
      <DataModule
        coll="rcas" singular="RCA" fields={fields} columns={columns} filters={filters} exportName="rca" search={['incidentNumber', 'system', 'rootCause', 'impact', 'category']}
        defaultSort={{ key: 'date', dir: 'desc' }}
        blank={() => ({ incidentNumber: '', date: new Date().toISOString().slice(0, 10), system: '', affectedUsers: 0, impact: '', why1: '', why2: '', why3: '', why4: '', why5: '', rootCause: '', category: 'Technology', corrective: '', preventive: '', lessons: '', status: 'Open' })}
        validate={(r, orig) => (db.rcas.some((x) => x.incidentNumber.toLowerCase() === String(r.incidentNumber).trim().toLowerCase() && x.id !== orig?.id) ? { incidentNumber: 'An RCA already exists for this incident' } : r.status === 'Closed' && (!String(r.corrective).trim() || !String(r.preventive).trim()) ? { status: 'Corrective and preventive actions are required before closing' } : null)}
        beforeSave={(r) => ({ ...r, incidentNumber: String(r.incidentNumber).trim(), affectedUsers: Number(r.affectedUsers) || 0 })}
        detail={(r) => (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2"><Badge tone={statusTone(r.status)}>{r.status}</Badge><Badge tone="info">{r.category}</Badge><Badge>{fmtDate(r.date)}</Badge><Badge>{r.affectedUsers} users affected</Badge></div>
            <div className="grid gap-4 sm:grid-cols-2"><div><div className="text-xs font-semibold text-muted">System affected</div><div>{r.system}</div></div><div><div className="text-xs font-semibold text-muted">Business impact</div><div className="text-sm">{r.impact}</div></div></div>
            <div>
              <div className="eyebrow mb-3">5-Why analysis</div>
              <ol className="relative space-y-3 border-l-2 border-primary/40 pl-5">
                {[r.why1, r.why2, r.why3, r.why4, r.why5].map((w, i) => w ? <li key={i} className="relative"><span className="absolute -left-[31px] top-0 grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span><div className="text-xs font-semibold text-muted">Why {i + 1}</div><div className="text-sm">{w}</div></li> : null)}
                <li className="relative"><span className="absolute -left-[31px] top-0 grid h-6 w-6 place-items-center rounded-full bg-danger text-xs font-bold text-white">!</span><div className="text-xs font-semibold text-danger">Root cause</div><div className="text-sm font-semibold">{r.rootCause}</div></li>
              </ol>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">{[['Corrective action', r.corrective], ['Preventive action', r.preventive]].map(([k, v]) => <div key={k} className="rounded-xl border border-fg/10 bg-fg/5 p-4"><div className="text-xs font-semibold text-muted">{k}</div><p className="mt-1 whitespace-pre-wrap text-sm">{v || '—'}</p></div>)}</div>
            <div><div className="text-xs font-semibold text-muted">Lessons learned</div><p className="mt-1 whitespace-pre-wrap text-sm">{r.lessons || '—'}</p></div>
          </div>
        )}
      />
    </Page>
  );
}
