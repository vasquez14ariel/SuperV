'use client';
import React from 'react';
import { CalendarClock, CheckCheck } from 'lucide-react';
import { useStore } from '@/lib/store';
import { FREQUENCIES, MAINT_STATUSES, TECHS, nextOccurrence } from '@/lib/entities';
import { maintenanceStatus } from '@/lib/metrics';
import { addDaysStr, fmtDate, todayStr } from '@/lib/utils';
import { DataModule, type ColDef, type FieldDef, type FilterDef } from '@/components/DataModule';
import { Badge, Button, Card, Page, PageHeader, Progress, StatTile, statusTone } from '@/components/ui';

const fields: FieldDef[] = [
  { key: 'asset', label: 'Asset / System', required: true, hint: 'Asset tag or system name' },
  { key: 'type', label: 'Maintenance Type', required: true },
  { key: 'frequency', label: 'Frequency', type: 'select', options: FREQUENCIES, required: true },
  { key: 'assignedTo', label: 'Assigned To', type: 'select', options: (db) => [...new Set([...TECHS, ...db.maintenance.map((m) => m.assignedTo).filter(Boolean)])], required: true },
  { key: 'scheduled', label: 'Date Scheduled', type: 'date', required: true },
  { key: 'completed', label: 'Date Completed', type: 'date' },
  { key: 'status', label: 'Status', type: 'select', options: MAINT_STATUSES, required: true },
];
const columns: ColDef[] = [
  { key: 'asset', label: 'Asset', render: (r) => <div><div className="font-medium">{r.asset}</div><div className="text-xs text-muted">{r.type}</div></div> },
  { key: 'frequency', label: 'Frequency', hide: 'md' },
  { key: 'assignedTo', label: 'Assigned to', hide: 'sm' },
  { key: 'scheduled', label: 'Scheduled', render: (r) => fmtDate(r.scheduled) },
  { key: 'completed', label: 'Completed', hide: 'lg', render: (r) => fmtDate(r.completed) },
  { key: 'status', label: 'Status', value: (r) => maintenanceStatus(r), render: (r) => { const s = maintenanceStatus(r); return <Badge tone={statusTone(s)}>{s}</Badge>; } },
];
const filters: FilterDef[] = [{ key: 'status', label: 'Status', options: MAINT_STATUSES, value: maintenanceStatus }, { key: 'frequency', label: 'Frequency', options: FREQUENCIES }];

export default function MaintenancePage() {
  const { db, can, update, create, toast, kpis } = useStore();
  const today = todayStr(); const soon = addDaysStr(14);
  const open = db.maintenance.filter((m) => maintenanceStatus(m) !== 'Completed').sort((a, b) => a.scheduled.localeCompare(b.scheduled));
  const overdue = open.filter((m) => maintenanceStatus(m) === 'Overdue');
  const upcoming = open.filter((m) => m.scheduled >= today && m.scheduled <= soon);

  const complete = (m: any) => {
    if (!update('maintenance', m.id, { completed: today, status: 'Completed' })) return;
    const next = nextOccurrence(m.frequency, m.scheduled > today ? m.scheduled : today);
    if (next && can('create', 'maintenance')) { const { id, ...rest } = m; create('maintenance', { ...rest, scheduled: next, completed: '', status: 'Scheduled' }); toast(`Completed. Next ${m.frequency.toLowerCase()} task scheduled for ${fmtDate(next)}.`, 'success'); }
    else toast('Marked complete.', 'success');
  };

  return (
    <Page>
      <PageHeader eyebrow="Section 7" title="Preventive Maintenance" icon={CalendarClock} subtitle="Recurring maintenance schedule. Completing a recurring task automatically schedules the next one." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Upcoming (14 days)" value={upcoming.length} /><StatTile label="Overdue" value={overdue.length} tone={overdue.length ? 'danger' : 'success'} />
        <StatTile label="Completion rate" value={`${kpis.pm}%`} tone={kpis.pm >= 90 ? 'success' : 'warning'} hint="Of tasks due to date" /><StatTile label="Completed" value={db.maintenance.filter((m) => maintenanceStatus(m) === 'Completed').length} tone="success" />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5"><h3 className="mb-3 font-semibold">Completion rate</h3><div className="text-4xl font-bold text-accent">{kpis.pm}%</div><Progress className="mt-3 h-3" value={kpis.pm} tone={kpis.pm >= 90 ? 'success' : 'warning'} label="Completion rate" /></Card>
        <Card className="p-5"><h3 className="mb-3 font-semibold text-danger">Overdue activities</h3><ul className="space-y-2 text-sm">{overdue.slice(0, 4).map((m) => <li key={m.id} className="flex justify-between gap-2 rounded-lg bg-danger/10 px-3 py-2"><span className="truncate">{m.asset} · {m.type}</span><span className="shrink-0 text-xs text-danger">{fmtDate(m.scheduled)}</span></li>)}{!overdue.length && <li className="text-muted">Nothing overdue.</li>}</ul></Card>
        <Card className="p-5"><h3 className="mb-3 font-semibold">Upcoming activities</h3><ul className="space-y-2 text-sm">{upcoming.slice(0, 4).map((m) => <li key={m.id} className="flex justify-between gap-2 rounded-lg bg-fg/5 px-3 py-2"><span className="truncate">{m.asset} · {m.type}</span><span className="shrink-0 text-xs text-muted">{fmtDate(m.scheduled)}</span></li>)}{!upcoming.length && <li className="text-muted">Nothing in the next 14 days.</li>}</ul></Card>
      </div>
      <DataModule
        coll="maintenance" singular="Task" fields={fields} columns={columns} filters={filters} exportName="maintenance" search={['asset', 'type', 'assignedTo']} defaultSort={{ key: 'scheduled', dir: 'asc' }}
        blank={() => ({ asset: '', type: '', frequency: 'Monthly', assignedTo: TECHS[0], scheduled: today, completed: '', status: 'Scheduled' })}
        validate={(r) => (r.completed && r.completed < r.scheduled ? { completed: 'Completion cannot be before the scheduled date' } : null)}
        beforeSave={(r) => ({ ...r, status: r.completed ? 'Completed' : r.status === 'Completed' ? 'Scheduled' : r.status, completed: r.status === 'Completed' && !r.completed ? today : r.completed })}
        rowActions={(r) => can('edit', 'maintenance') && maintenanceStatus(r) !== 'Completed' ? <Button size="sm" variant="ghost" onClick={() => complete(r)} title="Mark complete"><CheckCheck className="h-4 w-4" /> Done</Button> : null}
      />
    </Page>
  );
}
