'use client';
import React from 'react';
import Link from 'next/link';
import { ArrowRight, BarChart3, CalendarClock, FileText, LayoutDashboard, Package, ScrollText, SearchCheck, ShieldCheck, Target, Ticket, Truck, WifiOff, Lock } from 'lucide-react';
import { useStore } from '@/lib/store';
import { roleLabel } from '@/lib/types';
import { ticketsByMonth, maintenanceStatus, warrantyExpiring } from '@/lib/metrics';
import { fmtDate } from '@/lib/utils';
import { KpiGrid } from '@/components/KpiGrid';
import { Areas, ChartCard, Lines } from '@/components/Charts';
import { Badge, Card, SectionTitle, priorityTone } from '@/components/ui';
import { InstallButton } from '@/components/InstallButton';

function HeroBackdrop() {
  // Deterministic "network operations" visual: nodes + links + glow, no external images, works offline.
  const nodes = [[8, 30], [20, 12], [31, 38], [44, 18], [57, 42], [68, 14], [80, 36], [92, 20], [14, 62], [38, 70], [62, 66], [86, 60]];
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [0, 8], [2, 9], [4, 10], [6, 11], [8, 9], [9, 10], [10, 11], [3, 6], [1, 3]];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[radial-gradient(900px_420px_at_70%_10%,rgb(var(--primary)/.35),transparent_65%),radial-gradient(700px_380px_at_10%_80%,rgb(34_211_238/.14),transparent_60%)]" />
      <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(rgb(var(--fg)/.07)_1px,transparent_1px),linear-gradient(90deg,rgb(var(--fg)/.07)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_60%_30%,#000_20%,transparent_75%)]" />
      <svg className="absolute inset-0 h-full w-full opacity-70" viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice">
        {links.map(([a, b], i) => <line key={i} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="rgb(96 165 250)" strokeOpacity=".35" strokeWidth=".18" strokeDasharray="1.2 1.2" style={{ animation: 'dash 3s linear infinite' }} />)}
        {nodes.map(([x, y], i) => <g key={i} style={{ animation: `drift ${5 + (i % 4)}s ease-in-out ${i * 0.3}s infinite` }}><circle cx={x} cy={y} r="1.3" fill="rgb(96 165 250)" fillOpacity=".15" /><circle cx={x} cy={y} r=".55" fill="#60A5FA" /></g>)}
      </svg>
      <div className="absolute inset-0 bg-gradient-to-b from-bg/20 via-bg/40 to-bg" />
    </div>
  );
}

export default function Home() {
  const { db, kpis, session, notices, can } = useStore();
  const trend = db.kpiHistory.map((h) => ({ month: h.month, 'SLA %': h.sla, 'Asset accuracy %': h.assetAccuracy, 'Vendor SLA %': h.vendorSla, 'PM %': h.pm }));
  const crit = db.tickets.filter((t) => t.priority === 'Critical' && (t.status === 'Open' || t.status === 'In Progress' || t.status === 'Pending')).slice(0, 4);
  const upcoming = db.maintenance.filter((m) => maintenanceStatus(m) !== 'Completed').sort((a, b) => a.scheduled.localeCompare(b.scheduled)).slice(0, 4);
  const expiring = db.assets.filter((a) => warrantyExpiring(a, 90)).length;
  const overdue = db.maintenance.filter((m) => maintenanceStatus(m) === 'Overdue').length;
  const behind = db.vendors.filter((v) => v.currentSla < v.slaTarget && v.status !== 'Inactive').length;

  const sections = [
    { href: '/dashboard/', icon: LayoutDashboard, title: 'IT Operations Overview', desc: 'Incident mix, priorities, recurring issues and SLA achievement at a glance.', stat: `${kpis.open} open tickets` },
    { href: '/tickets/', icon: Ticket, title: 'Ticket Management', desc: 'Log, triage and resolve tickets with search, filters, sorting and CSV export.', stat: `${kpis.backlog} in backlog` },
    { href: '/rca/', icon: SearchCheck, title: 'Root Cause Analysis', desc: '5-Why investigations with corrective and preventive actions that stop repeats.', stat: `${db.rcas.filter((r) => r.status !== 'Closed').length} open RCAs` },
    { href: '/assets/', icon: Package, title: 'Asset Management', desc: 'Full device lifecycle: assignment, condition, warranty and location tracking.', stat: `${expiring} warranties expiring` },
    { href: '/vendors/', icon: Truck, title: 'Vendor Performance', desc: 'SLA targets vs actuals, ranking and resolution times for every supplier.', stat: `${behind} below SLA` },
    { href: '/maintenance/', icon: CalendarClock, title: 'Preventive Maintenance', desc: 'Recurring schedules, overdue alerts and completion rate tracking.', stat: `${overdue} overdue` },
    { href: '/reports/', icon: FileText, title: 'Reports & Analytics', desc: 'Auto-generated weekly executive report with one-click PDF export.', stat: 'Weekly report ready' },
    { href: '/roadmap/', icon: Target, title: '90-Day Improvement Roadmap', desc: 'Learn the environment, standardise processes, optimise KPIs.', stat: `${db.roadmap.filter((r) => r.done).length}/${db.roadmap.length} done` },
  ];

  return (
    <>
      <section className="relative -mt-16 overflow-hidden pb-28 pt-28 sm:pt-32" aria-labelledby="hero-title">
        <HeroBackdrop />
        <div className="relative mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-8">
          <div className="animate-fadeUp inline-flex items-center gap-3 rounded-full border border-fg/15 bg-card/60 py-1.5 pl-1.5 pr-4 backdrop-blur-md">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-primary to-accent text-xs font-bold text-white">{(session.name || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
            <span className="text-sm"><b>Welcome, {session.name}</b> <span className="text-muted">· {roleLabel(session.role)}</span></span>
          </div>
          <h1 id="hero-title" className="animate-fadeUp mt-6 max-w-4xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl"><span className="text-gradient">Ultimate IT Supervisor</span> Command Center</h1>
          <p className="animate-fadeUp mt-5 max-w-2xl text-base text-muted sm:text-lg">Centralized platform for IT Operations, Incident Management, Asset Tracking, RCA Analysis, Vendor Monitoring, KPI Reporting, and Service Excellence.</p>
          <div className="animate-fadeUp mt-8 flex flex-wrap items-center gap-3">
            <Link href="/dashboard/" className="btn btn-primary !px-6 !py-3 text-base">Launch Dashboard <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/reports/" className="btn btn-outline !px-6 !py-3 text-base"><FileText className="h-4 w-4" /> View Reports</Link>
            <InstallButton className="!py-3" />
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
            {[[WifiOff, 'Works offline'], [Lock, 'Role-based access'], [ScrollText, 'Tamper-evident audit trail'], [ShieldCheck, 'Local-first data']].map(([I, t]: any) => <li key={t} className="inline-flex items-center gap-1.5"><I className="h-4 w-4 text-accent" />{t}</li>)}
          </ul>
        </div>
      </section>

      <div className="relative z-10 mx-auto -mt-20 max-w-[1500px] px-4 sm:px-6 lg:px-8">
        <div className="eyebrow mb-3">Section 1 · Executive Dashboard</div>
        <KpiGrid keys={['sla', 'open', 'critical', 'accuracy', 'vendorSla', 'csat', 'resolution', 'pm']} className="xl:grid-cols-4" />

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <ChartCard title="KPI Trend" subtitle="12-month performance, % of target areas" height={260}><Lines data={trend} xKey="month" domain={[60, 100]} series={[{ key: 'SLA %', name: 'SLA %', color: '#3B82F6' }, { key: 'Asset accuracy %', name: 'Asset accuracy %', color: '#22D3EE' }, { key: 'Vendor SLA %', name: 'Vendor SLA %', color: '#10B981' }, { key: 'PM %', name: 'PM %', color: '#F59E0B' }]} /></ChartCard>
          <ChartCard title="Ticket Volume" subtitle="Opened vs closed, last 6 months" height={260}><Areas data={ticketsByMonth(db, 6)} xKey="month" series={[{ key: 'opened', name: 'Opened', color: '#3B82F6' }, { key: 'closed', name: 'Closed', color: '#10B981' }]} /></ChartCard>
        </div>

        <div className="mt-14">
          <SectionTitle eyebrow="Section 2 · IT Operations Overview" title="What needs attention now" action={<Link href="/notifications/" className="text-sm font-semibold text-accent hover:underline">All notifications ({notices.filter((n) => !n.read).length} unread)</Link>} />
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="p-5"><h3 className="mb-3 font-semibold">Critical incidents</h3>
              {crit.length ? <ul className="space-y-2">{crit.map((t) => <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg bg-fg/5 px-3 py-2 text-sm"><span className="min-w-0 truncate"><b>{t.number}</b> {t.title}</span><Badge tone={priorityTone(t.priority)}>{t.status}</Badge></li>)}</ul> : <p className="text-sm text-muted">No open critical incidents. 🎉</p>}
            </Card>
            <Card className="p-5"><h3 className="mb-3 font-semibold">Upcoming & overdue maintenance</h3>
              <ul className="space-y-2">{upcoming.map((m) => { const s = maintenanceStatus(m); return <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-fg/5 px-3 py-2 text-sm"><span className="min-w-0 truncate">{m.asset} · {m.type}</span><Badge tone={s === 'Overdue' ? 'danger' : 'info'}>{fmtDate(m.scheduled)}</Badge></li>; })}{!upcoming.length && <li className="text-sm text-muted">Nothing scheduled.</li>}</ul>
            </Card>
            <Card className="p-5"><h3 className="mb-3 font-semibold">Latest alerts</h3>
              <ul className="space-y-2">{notices.slice(0, 4).map((n) => <li key={n.id} className="rounded-lg bg-fg/5 px-3 py-2 text-sm"><Badge tone={n.severity === 'critical' ? 'danger' : n.severity === 'warning' ? 'warning' : 'info'} className="mr-2">{n.severity}</Badge>{n.title}</li>)}{!notices.length && <li className="text-sm text-muted">All clear.</li>}</ul>
            </Card>
          </div>
        </div>

        <div className="mt-14 pb-16">
          <SectionTitle eyebrow="Sections 3 – 9" title="Command modules" subtitle="Everything an IT Supervisor runs day to day, in one place." />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {sections.map((s, i) => (
              <Link key={s.href} href={s.href} style={{ animationDelay: `${i * 40}ms` }} className="glass glass-hover animate-fadeUp group block p-5">
                <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-accent transition group-hover:shadow-glow"><s.icon className="h-5 w-5" aria-hidden /></span>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mt-1 min-h-[3.5rem] text-sm text-muted">{s.desc}</p>
                <div className="mt-4 flex items-center justify-between text-xs"><Badge tone="info">{s.stat}</Badge><ArrowRight className="h-4 w-4 text-muted transition group-hover:translate-x-1 group-hover:text-accent" /></div>
              </Link>
            ))}
          </div>
          {!can('create', 'tickets') && <p className="mt-6 text-center text-xs text-muted">You are signed in with a view-only role. Switch roles from your profile menu (demo mode) to try other permission levels.</p>}
        </div>
      </div>
    </>
  );
}
