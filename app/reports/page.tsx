'use client';
import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Printer } from 'lucide-react';
import { useStore } from '@/lib/store';
import { maintenanceStatus, ticketMet, warrantyExpiring, countBy, ticketsByMonth } from '@/lib/metrics';
import { dayOf, fmtDate, fmtDateTime, localDate, todayStr } from '@/lib/utils';
import { Areas, Bars, ChartCard, Lines } from '@/components/Charts';
import { Badge, Button, Card, Empty, Page, PageHeader, Tabs, priorityTone, statusTone } from '@/components/ui';

const mondayOf = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return localDate(x); };
const plus = (s: string, n: number) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return localDate(d); };
const RANK: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

function Section({ n, title, count, children }: { n: number; title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 flex items-center gap-2 border-b border-fg/10 pb-1.5 text-base font-bold"><span className="text-accent">{n}.</span> {title}{count != null && <Badge className="ml-1">{count}</Badge>}</h2>
      {children}
    </section>
  );
}
const None = ({ t = 'Nothing to report for this period.' }: { t?: string }) => <p className="py-2 text-sm text-muted">{t}</p>;

export default function ReportsPage() {
  const { db, kpis, session, logAudit } = useStore();
  const [tab, setTab] = useState<'weekly' | 'analytics'>('weekly');
  const [start, setStart] = useState(() => mondayOf(new Date()));
  const end = plus(start, 6);
  const inRange = (s?: string) => { const d = dayOf(s); return !!d && d >= start && d <= end; };

  const r = useMemo(() => {
    const isOpen = (t: any) => !['Resolved', 'Closed'].includes(t.status);
    const open = db.tickets.filter(isOpen).sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.dateOpened.localeCompare(b.dateOpened));
    const closed = db.tickets.filter((t) => t.dateClosed && inRange(t.dateClosed));
    const opened = db.tickets.filter((t) => inRange(t.dateOpened));
    const critical = db.tickets.filter((t) => t.priority === 'Critical' && (inRange(t.dateOpened) || isOpen(t)));
    const rcas = db.rcas.filter((x) => inRange(x.date) || x.status !== 'Closed');
    const assetAudit = db.audit.filter((e) => e.entity === 'assets' && ['create', 'update', 'delete'].includes(e.action) && inRange(e.ts));
    const vendorAudit = db.audit.filter((e) => e.entity === 'vendors' && ['create', 'update', 'delete'].includes(e.action) && inRange(e.ts));
    const improvements = db.roadmap.filter((x) => x.done && inRange(x.doneDate));
    return { open, closed, opened, critical, rcas, assetAudit, vendorAudit, improvements, expiring: db.assets.filter((a) => warrantyExpiring(a, 30)), repair: db.assets.filter((a) => a.status === 'Under Repair' || a.status === 'Lost'), belowSla: db.vendors.filter((v) => v.status !== 'Inactive' && v.currentSla < v.slaTarget), overdue: db.maintenance.filter((m) => maintenanceStatus(m) === 'Overdue') };
  }, [db, start]); // eslint-disable-line

  const analytics = useMemo(() => ({
    sla: db.kpiHistory.map((h) => ({ month: h.month, 'SLA %': h.sla })), res: db.kpiHistory.map((h) => ({ month: h.month, 'Hours': h.resolutionHrs })),
    vol: ticketsByMonth(db, 6), csat: db.kpiHistory.map((h) => ({ month: h.month, CSAT: h.csat })), imp: db.kpiHistory.map((h) => ({ month: h.month, improvements: h.improvements })),
    cats: countBy(db.tickets, (t) => t.category),
  }), [db]);

  const print = () => { logAudit('export', 'reports', `Generated weekly report ${start} to ${end} (print / PDF)`); setTimeout(() => window.print(), 50); };
  const T = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
    <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-fg/20 text-muted">{head.map((h) => <th key={h} className="py-1.5 pr-3 font-semibold">{h}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i} className="border-b border-fg/10 align-top">{row.map((c, j) => <td key={j} className="py-1.5 pr-3">{c}</td>)}</tr>)}</tbody></table></div>
  );

  return (
    <Page>
      <PageHeader eyebrow="Section 8" title="Reports & Analytics" icon={FileText} subtitle="Weekly executive report generated automatically from live data. Export to PDF with one click." actions={<Tabs value={tab} onChange={setTab} tabs={[{ id: 'weekly', label: 'Weekly report' }, { id: 'analytics', label: 'Analytics' }]} />} />

      {tab === 'analytics' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="SLA Trend" subtitle="% resolved within target" height={260}><Lines data={analytics.sla} xKey="month" domain={[80, 100]} series={[{ key: 'SLA %', name: 'SLA %', color: '#3B82F6' }]} /></ChartCard>
          <ChartCard title="Ticket Volume" subtitle="Opened vs closed" height={260}><Areas data={analytics.vol} xKey="month" series={[{ key: 'opened', name: 'Opened', color: '#3B82F6' }, { key: 'closed', name: 'Closed', color: '#10B981' }]} /></ChartCard>
          <ChartCard title="Average Resolution Time" subtitle="Hours" height={260}><Lines data={analytics.res} xKey="month" series={[{ key: 'Hours', name: 'Hours', color: '#F59E0B' }]} /></ChartCard>
          <ChartCard title="CSAT" subtitle="1 to 5" height={260}><Lines data={analytics.csat} xKey="month" domain={[3, 5]} series={[{ key: 'CSAT', name: 'CSAT', color: '#A78BFA' }]} /></ChartCard>
          <ChartCard title="Incident Categories" height={260}><Bars data={analytics.cats} xKey="name" horizontal series={[{ key: 'value', name: 'Tickets', color: '#22D3EE' }]} /></ChartCard>
          <ChartCard title="Monthly Improvements" height={260}><Bars data={analytics.imp} xKey="month" series={[{ key: 'improvements', name: 'Improvements', color: '#10B981' }]} /></ChartCard>
        </div>
      ) : (
        <>
          <div className="no-print mb-4 flex flex-wrap items-center gap-2">
            <Button size="icon" onClick={() => setStart(plus(start, -7))} aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></Button>
            <div className="rounded-xl border border-fg/10 bg-fg/5 px-4 py-2 text-sm font-semibold">{fmtDate(start)} – {fmtDate(end)}</div>
            <Button size="icon" onClick={() => setStart(plus(start, 7))} disabled={plus(start, 7) > todayStr()} aria-label="Next week"><ChevronRight className="h-4 w-4" /></Button>
            <Button size="sm" variant="ghost" onClick={() => setStart(mondayOf(new Date()))}>This week</Button>
            <Button variant="primary" className="ml-auto" onClick={print}><Printer className="h-4 w-4" /> Export PDF</Button>
          </div>

          <Card className="print-area p-6 sm:p-8">
            <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-fg/10 pb-4">
              <div><div className="eyebrow">IT Operations · Weekly Report</div><h2 className="text-2xl font-bold">Week of {fmtDate(start)}</h2><p className="text-sm text-muted">{fmtDate(start)} to {fmtDate(end)} · Prepared by {session.name} · Generated {fmtDateTime(new Date().toISOString())}</p></div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">{[['Opened', r.opened.length], ['Closed', r.closed.length], ['Open now', r.open.length], ['Critical', r.critical.length]].map(([k, v]) => <div key={k as string} className="print-keep-bg rounded-lg bg-fg/5 px-3 py-2"><div className="text-lg font-bold">{v}</div><div className="text-muted">{k}</div></div>)}</div>
            </header>

            <div className="mb-6 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {[['SLA compliance', `${kpis.sla}%`], ['Avg resolution', `${kpis.resolution} h`], ['CSAT', `${kpis.csat} / 5`], ['Backlog (>7d)', kpis.backlog], ['Asset accuracy', `${kpis.accuracy}%`], ['Vendor SLA', `${kpis.vendorSla}%`], ['PM completion', `${kpis.pm}%`], ['PM overdue', r.overdue.length]].map(([k, v]) => <div key={k as string} className="rounded-lg border border-fg/10 px-3 py-2"><div className="text-xs text-muted">{k}</div><div className="font-semibold">{v}</div></div>)}
            </div>

            <Section n={1} title="Open Tickets" count={r.open.length}>{r.open.length ? <T head={['Ticket', 'Issue', 'Priority', 'Status', 'Assigned', 'Opened']} rows={r.open.slice(0, 15).map((t) => [t.number, t.title, <Badge key="p" tone={priorityTone(t.priority)}>{t.priority}</Badge>, t.status, t.assignedTo || '—', fmtDate(t.dateOpened)])} /> : <None t="No open tickets." />}{r.open.length > 15 && <p className="mt-1 text-xs text-muted">Showing 15 of {r.open.length} (highest priority first).</p>}</Section>
            <Section n={2} title="Closed Tickets" count={r.closed.length}>{r.closed.length ? <T head={['Ticket', 'Issue', 'Priority', 'Closed', 'SLA']} rows={r.closed.slice(0, 15).map((t) => [t.number, t.title, t.priority, fmtDate(t.dateClosed), ticketMet(t) ? 'Met' : 'Breached'])} /> : <None t="No tickets were closed this week." />}</Section>
            <Section n={3} title="Critical Incidents" count={r.critical.length}>{r.critical.length ? <T head={['Ticket', 'Issue', 'Status', 'Opened', 'Assigned']} rows={r.critical.map((t) => [t.number, t.title, <Badge key="s" tone={statusTone(t.status)}>{t.status}</Badge>, fmtDate(t.dateOpened), t.assignedTo || '—'])} /> : <None t="No critical incidents." />}</Section>
            <Section n={4} title="RCA Summary" count={r.rcas.length}>{r.rcas.length ? <T head={['Incident', 'System', 'Root cause', 'Category', 'Status']} rows={r.rcas.map((x) => [x.incidentNumber, x.system, x.rootCause, x.category, x.status])} /> : <None />}</Section>
            <Section n={5} title="Asset Updates">
              <p className="mb-2 text-sm">{r.assetAudit.length} asset record change(s) this week · {r.expiring.length} warranty(ies) expiring within 30 days · {r.repair.length} under repair / lost.</p>
              {r.assetAudit.length ? <ul className="list-disc space-y-0.5 pl-5 text-xs">{r.assetAudit.slice(0, 10).map((e) => <li key={e.id}>{e.summary} <span className="text-muted">({e.actor}, {fmtDate(e.ts)})</span></li>)}</ul> : <None t="No asset changes recorded this week." />}
              {r.expiring.length > 0 && <p className="mt-2 text-xs"><b>Warranty expiring:</b> {r.expiring.map((a) => `${a.tag} (${fmtDate(a.warranty)})`).join(', ')}</p>}
            </Section>
            <Section n={6} title="Vendor Updates">
              <p className="mb-2 text-sm">{r.vendorAudit.length} vendor record change(s) · {r.belowSla.length} vendor(s) below SLA target.</p>
              {r.belowSla.length > 0 && <T head={['Vendor', 'Service', 'Target', 'Current']} rows={r.belowSla.map((v) => [v.name, v.service, `${v.slaTarget}%`, `${v.currentSla}%`])} />}
              {r.vendorAudit.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">{r.vendorAudit.slice(0, 8).map((e) => <li key={e.id}>{e.summary}</li>)}</ul>}
              {!r.belowSla.length && !r.vendorAudit.length && <None t="All vendors on target; no changes recorded." />}
            </Section>
            <Section n={7} title="Improvements Completed" count={r.improvements.length}>{r.improvements.length ? <ul className="list-disc space-y-0.5 pl-5 text-sm">{r.improvements.map((x) => <li key={x.id}>{x.title} <span className="text-muted">(Month {x.phase / 30}, {x.owner})</span></li>)}</ul> : <None t="No roadmap items were completed this week." />}<p className="mt-1 text-xs text-muted">Roadmap overall: {db.roadmap.filter((x) => x.done).length} of {db.roadmap.length} complete.</p></Section>
            <p className="mt-8 border-t border-fg/10 pt-3 text-[11px] text-muted">Source: Ultimate IT Supervisor Command Center. Figures are computed from records on this device{session.source === 'supabase' ? ' (synced with Supabase)' : ''}.</p>
          </Card>
          {!db.tickets.length && <Card className="mt-4"><Empty title="No data yet">Add tickets to populate this report.</Empty></Card>}
        </>
      )}
    </Page>
  );
}
