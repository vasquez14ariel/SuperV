'use client';
import React from 'react';
import { Ticket } from 'lucide-react';
import { useStore } from '@/lib/store';
import { DEPARTMENTS, PRIORITIES, TECHS, TICKET_CATEGORIES, TICKET_STATUSES, nextTicketNumber } from '@/lib/entities';
import { ticketMet, SLA_HOURS } from '@/lib/metrics';
import { fmtDate } from '@/lib/utils';
import { DataModule, type ColDef, type FieldDef, type FilterDef } from '@/components/DataModule';
import { Badge, Page, PageHeader, StatTile, priorityTone, statusTone } from '@/components/ui';

const fields: FieldDef[] = [
  { key: 'number', label: 'Ticket Number', required: true, group: 'Ticket' },
  { key: 'dateOpened', label: 'Date Opened', type: 'datetime', required: true },
  { key: 'reportedBy', label: 'Reported By', required: true },
  { key: 'department', label: 'Department', type: 'select', options: DEPARTMENTS, required: true },
  { key: 'category', label: 'Category', type: 'select', options: TICKET_CATEGORIES, required: true },
  { key: 'title', label: 'Issue Title', required: true, full: true },
  { key: 'description', label: 'Issue Description', type: 'textarea', required: true },
  { key: 'priority', label: 'Priority', type: 'select', options: PRIORITIES, required: true, group: 'Handling', hint: 'SLA targets: Critical 4h, High 8h, Medium 24h, Low 72h' },
  { key: 'status', label: 'Status', type: 'select', options: TICKET_STATUSES, required: true },
  { key: 'assignedTo', label: 'Assigned To', type: 'select', options: (db) => [...new Set([...TECHS, ...db.tickets.map((t) => t.assignedTo).filter(Boolean)])] },
  { key: 'dateClosed', label: 'Date Closed', type: 'datetime', hint: 'Filled automatically when resolved or closed' },
  { key: 'resolution', label: 'Resolution Notes', type: 'textarea', group: 'Resolution' },
  { key: 'csat', label: 'Customer rating (1-5)', type: 'number', min: 1, step: 1, hint: 'Optional, feeds the CSAT KPI' },
];
const columns: ColDef[] = [
  { key: 'number', label: 'Ticket', render: (r) => <span className="font-mono text-xs font-semibold text-accent">{r.number}</span> },
  { key: 'title', label: 'Issue', render: (r) => <div><div className="font-medium">{r.title}</div><div className="text-xs text-muted">{r.category}</div></div> },
  { key: 'priority', label: 'Priority', value: (r) => PRIORITIES.indexOf(r.priority), render: (r) => <Badge tone={priorityTone(r.priority)}>{r.priority}</Badge> },
  { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  { key: 'reportedBy', label: 'Reported by', hide: 'md' },
  { key: 'department', label: 'Department', hide: 'lg' },
  { key: 'assignedTo', label: 'Assigned to', hide: 'md' },
  { key: 'dateOpened', label: 'Opened', hide: 'sm', render: (r) => fmtDate(r.dateOpened) },
  { key: 'sla', label: 'SLA', hide: 'xl', value: (r) => (ticketMet(r) == null ? '' : ticketMet(r) ? 'Met' : 'Breached'), render: (r) => { const m = ticketMet(r); return m == null ? <span className="text-muted">—</span> : <Badge tone={m ? 'success' : 'danger'}>{m ? 'Met' : 'Breached'}</Badge>; } },
];
const filters: FilterDef[] = [
  { key: 'status', label: 'Status', options: TICKET_STATUSES },
  { key: 'priority', label: 'Priority', options: PRIORITIES },
  { key: 'department', label: 'Department', options: DEPARTMENTS },
  { key: 'assignedTo', label: 'Assignee', options: TECHS },
];

export default function TicketsPage() {
  const { db, kpis } = useStore();
  const n = (s: string) => db.tickets.filter((t) => t.status === s).length;
  return (
    <Page>
      <PageHeader eyebrow="Section 3" title="Ticket Management" icon={Ticket} subtitle="Log, triage and resolve incidents. Search, filter, sort and export to CSV." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Total" value={db.tickets.length} tone="neutral" />
        <StatTile label="Open" value={n('Open')} />
        <StatTile label="In progress" value={n('In Progress')} tone="warning" hint={`${n('Pending')} pending`} />
        <StatTile label="Critical open" value={kpis.critical} tone={kpis.critical ? 'danger' : 'success'} />
        <StatTile label="SLA compliance" value={`${kpis.sla}%`} tone={kpis.sla >= 95 ? 'success' : 'warning'} hint="Target 95%" />
        <StatTile label="Avg resolution" value={`${kpis.resolution} h`} tone="neutral" hint={`${kpis.backlog} in backlog`} />
      </div>
      <DataModule
        coll="tickets" singular="Ticket" fields={fields} columns={columns} filters={filters} exportName="tickets"
        search={['number', 'title', 'description', 'reportedBy', 'department', 'assignedTo', 'category']} defaultSort={{ key: 'dateOpened', dir: 'desc' }}
        blank={(d) => ({ number: nextTicketNumber(d), dateOpened: new Date().toISOString(), reportedBy: '', department: DEPARTMENTS[0], category: 'Other', title: '', description: '', priority: 'Medium', status: 'Open', assignedTo: '', dateClosed: '', resolution: '', csat: '' })}
        validate={(r, orig) => {
          const e: Record<string, string> = {};
          if (db.tickets.some((t) => t.number.toLowerCase() === String(r.number).trim().toLowerCase() && t.id !== orig?.id)) e.number = 'This ticket number already exists';
          const done = r.status === 'Resolved' || r.status === 'Closed';
          if (done && !String(r.resolution || '').trim()) e.resolution = 'Resolution notes are required to resolve or close a ticket';
          if (r.dateClosed && r.dateOpened && r.dateClosed < r.dateOpened) e.dateClosed = 'Cannot be before the date opened';
          if (r.csat !== '' && r.csat != null && (r.csat < 1 || r.csat > 5)) e.csat = 'Enter a rating from 1 to 5';
          return e;
        }}
        beforeSave={(r) => {
          const done = r.status === 'Resolved' || r.status === 'Closed';
          r.number = String(r.number).trim();
          r.dateClosed = done ? r.dateClosed || new Date().toISOString() : '';
          r.csat = r.csat === '' || r.csat == null ? undefined : Number(r.csat);
          return r;
        }}
        detail={(r) => (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2"><Badge tone={priorityTone(r.priority)}>{r.priority}</Badge><Badge tone={statusTone(r.status)}>{r.status}</Badge><Badge>{r.category}</Badge>{ticketMet(r) != null && <Badge tone={ticketMet(r) ? 'success' : 'danger'}>SLA {ticketMet(r) ? 'met' : 'breached'} (target {SLA_HOURS[r.priority]}h)</Badge>}</div>
            <h3 className="text-lg font-semibold">{r.title}</h3>
            <p className="whitespace-pre-wrap text-sm text-muted">{r.description}</p>
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              {[['Reported by', r.reportedBy], ['Department', r.department], ['Assigned to', r.assignedTo || 'Unassigned'], ['Opened', fmtDate(r.dateOpened)], ['Closed', fmtDate(r.dateClosed)], ['Rating', r.csat ? `${r.csat} / 5` : '—']].map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-muted">{k}</dt><dd>{v}</dd></div>)}
            </dl>
            <div><div className="text-xs font-semibold text-muted">Resolution notes</div><p className="mt-1 whitespace-pre-wrap text-sm">{r.resolution || '—'}</p></div>
          </div>
        )}
      />
    </Page>
  );
}
