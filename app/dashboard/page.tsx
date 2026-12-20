'use client';
import React, { useMemo } from 'react';
import { LayoutDashboard } from 'lucide-react';
import { useStore } from '@/lib/store';
import { roleLabel } from '@/lib/types';
import { countBy, slaByPriority, ticketsByMonth } from '@/lib/metrics';
import { KpiGrid } from '@/components/KpiGrid';
import { Areas, Bars, ChartCard, Donut, Lines, PRIORITY_COLORS, STATUS_COLORS } from '@/components/Charts';
import { Page, PageHeader, SectionTitle } from '@/components/ui';

export default function Dashboard() {
  const { db, session } = useStore();
  const d = useMemo(() => {
    const prio = ['Critical', 'High', 'Medium', 'Low'].map((p) => ({ name: p, value: db.tickets.filter((t) => t.priority === p).length }));
    return {
      trend: db.kpiHistory.map((h) => ({ month: h.month, 'SLA %': h.sla, 'Asset accuracy %': h.assetAccuracy, 'Vendor SLA %': h.vendorSla, 'PM %': h.pm })),
      monthly: ticketsByMonth(db, 6),
      incidents: countBy(db.tickets, (t) => t.category),
      prio,
      recurring: countBy(db.tickets, (t) => t.title).slice(0, 7),
      sla: slaByPriority(db),
      assetStatus: countBy(db.assets, (a) => a.status),
      vendors: db.vendors.map((v) => ({ name: v.name.split(' ')[0], Target: v.slaTarget, Actual: v.currentSla })),
      improvements: db.kpiHistory.map((h) => ({ month: h.month, improvements: h.improvements })),
      csat: db.kpiHistory.map((h) => ({ month: h.month, CSAT: h.csat })),
    };
  }, [db]);

  return (
    <Page>
      <PageHeader eyebrow="Section 1" title="Executive Dashboard" icon={LayoutDashboard} subtitle={`Welcome, ${session.name} · ${roleLabel(session.role)}. Live view computed from your local data.`} />
      <KpiGrid keys={['sla', 'open', 'closed', 'backlog', 'resolution', 'csat', 'accuracy', 'vendorSla', 'pm', 'critical']} />

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="KPI Trend" subtitle="SLA, asset accuracy, vendor SLA and preventive maintenance over 12 months" height={300}>
          <Lines data={d.trend} xKey="month" domain={[60, 100]} unit="%" series={[{ key: 'SLA %', name: 'SLA %', color: '#3B82F6' }, { key: 'Asset accuracy %', name: 'Asset accuracy %', color: '#22D3EE' }, { key: 'Vendor SLA %', name: 'Vendor SLA %', color: '#10B981' }, { key: 'PM %', name: 'PM %', color: '#F59E0B' }]} />
        </ChartCard>
        <ChartCard title="Incident Distribution" subtitle="Tickets by category" height={300}><Donut data={d.incidents} center="tickets" /></ChartCard>
        <ChartCard className="lg:col-span-2" title="Monthly Ticket Trend" subtitle="Opened vs closed, last 6 months" height={280}><Areas data={d.monthly} xKey="month" series={[{ key: 'opened', name: 'Opened', color: '#3B82F6' }, { key: 'closed', name: 'Closed', color: '#10B981' }]} /></ChartCard>
        <ChartCard title="Ticket Priority Breakdown" subtitle="All tickets by priority" height={280}><Bars data={d.prio} xKey="name" series={[{ key: 'value', name: 'Tickets' }]} colorByPoint colors={Object.values(PRIORITY_COLORS)} /></ChartCard>
        <ChartCard className="lg:col-span-2" title="Top Recurring Issues" subtitle="Most frequently reported problems: candidates for RCA or a knowledge-base article" height={320}><Bars data={d.recurring} xKey="name" horizontal series={[{ key: 'value', name: 'Tickets', color: '#3B82F6' }]} /></ChartCard>
        <ChartCard title="SLA Achievement" subtitle="Resolved within target, by priority (goal 95%)" height={320}><Bars data={d.sla} xKey="name" domain={[0, 100]} unit="%" target={95} series={[{ key: 'actual', name: 'Actual %', color: '#10B981' }]} /></ChartCard>
      </div>

      <div className="mt-12">
        <SectionTitle eyebrow="Section 2" title="IT Operations Overview" subtitle="Assets, vendors and continuous improvement" />
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="Asset Status" height={280}><Donut data={d.assetStatus} colors={STATUS_COLORS} center="assets" /></ChartCard>
          <ChartCard title="Vendor Performance" subtitle="Actual SLA vs target" height={280}><Bars data={d.vendors} xKey="name" domain={[90, 100]} unit="%" series={[{ key: 'Target', name: 'Target', color: '#64748B' }, { key: 'Actual', name: 'Actual', color: '#3B82F6' }]} /></ChartCard>
          <ChartCard title="Monthly Improvements" subtitle="Improvements delivered per month" height={280}><Bars data={d.improvements} xKey="month" series={[{ key: 'improvements', name: 'Improvements', color: '#22D3EE' }]} /></ChartCard>
          <ChartCard className="lg:col-span-3" title="CSAT Trend" subtitle="Customer satisfaction (1 to 5)" height={220}><Lines data={d.csat} xKey="month" domain={[3, 5]} series={[{ key: 'CSAT', name: 'CSAT', color: '#A78BFA' }]} /></ChartCard>
        </div>
      </div>
    </Page>
  );
}
