'use client';
import React, { useMemo } from 'react';
import { Truck } from 'lucide-react';
import { useStore } from '@/lib/store';
import { VENDOR_STATUSES } from '@/lib/entities';
import { DataModule, type ColDef, type FieldDef, type FilterDef } from '@/components/DataModule';
import { Bars, ChartCard } from '@/components/Charts';
import { Badge, Card, Page, PageHeader, Progress, StatTile, statusTone } from '@/components/ui';

const fields: FieldDef[] = [
  { key: 'name', label: 'Vendor Name', required: true, group: 'Vendor' },
  { key: 'service', label: 'Service', required: true },
  { key: 'contact', label: 'Contact Person', required: true },
  { key: 'email', label: 'Email', type: 'email', required: true },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'status', label: 'Status', type: 'select', options: VENDOR_STATUSES, required: true },
  { key: 'slaTarget', label: 'SLA Target (%)', type: 'number', step: 0.1, min: 0, required: true, group: 'Performance' },
  { key: 'currentSla', label: 'Current SLA (%)', type: 'number', step: 0.1, min: 0, required: true },
  { key: 'avgResolutionHrs', label: 'Avg Resolution Time (hours)', type: 'number', step: 0.1, min: 0 },
];
const columns: ColDef[] = [
  { key: 'name', label: 'Vendor', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.service}</div></div> },
  { key: 'contact', label: 'Contact', hide: 'md', render: (r) => <div><div>{r.contact}</div><a className="text-xs text-accent hover:underline" href={`mailto:${r.email}`} onClick={(e) => e.stopPropagation()}>{r.email}</a></div> },
  { key: 'slaTarget', label: 'Target', render: (r) => `${r.slaTarget}%` },
  { key: 'currentSla', label: 'Current', render: (r) => <Badge tone={r.currentSla >= r.slaTarget ? 'success' : 'danger'}>{r.currentSla}%</Badge> },
  { key: 'avgResolutionHrs', label: 'Avg resolution', hide: 'sm', render: (r) => `${r.avgResolutionHrs} h` },
  { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
];
const filters: FilterDef[] = [{ key: 'status', label: 'Status', options: VENDOR_STATUSES }];

export default function VendorsPage() {
  const { db, kpis } = useStore();
  const d = useMemo(() => {
    const v = db.vendors;
    return {
      perf: v.map((x) => ({ name: x.name.split(' ')[0], Target: x.slaTarget, Actual: x.currentSla })),
      rank: [...v].sort((a, b) => b.currentSla - a.currentSla),
      res: [...v].sort((a, b) => a.avgResolutionHrs - b.avgResolutionHrs).map((x) => ({ name: x.name.split(' ')[0], hours: x.avgResolutionHrs })),
    };
  }, [db.vendors]);
  const below = db.vendors.filter((v) => v.status !== 'Inactive' && v.currentSla < v.slaTarget).length;
  return (
    <Page>
      <PageHeader eyebrow="Section 6" title="Vendor Management" icon={Truck} subtitle="Hold suppliers to their SLAs: performance, ranking and resolution times." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Vendors" value={db.vendors.length} tone="neutral" /><StatTile label="Average SLA" value={`${kpis.vendorSla}%`} tone="success" /><StatTile label="Below target" value={below} tone={below ? 'danger' : 'success'} />
        <StatTile label="Under review" value={db.vendors.filter((v) => v.status === 'Under Review').length} tone="warning" />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Vendor Performance" subtitle="Actual vs target SLA" height={280}><Bars data={d.perf} xKey="name" domain={[90, 100]} unit="%" series={[{ key: 'Target', name: 'Target', color: '#64748B' }, { key: 'Actual', name: 'Actual', color: '#3B82F6' }]} /></ChartCard>
        <Card className="p-5"><h3 className="font-semibold">Vendor SLA Ranking</h3><p className="mb-3 text-xs text-muted">Highest current SLA first</p>
          <ol className="space-y-3">{d.rank.map((v, i) => <li key={v.id}><div className="mb-1 flex justify-between text-sm"><span><b className="mr-2 text-accent">#{i + 1}</b>{v.name}</span><span className={v.currentSla >= v.slaTarget ? 'text-success' : 'text-danger'}>{v.currentSla}%</span></div><Progress value={v.currentSla} tone={v.currentSla >= v.slaTarget ? 'success' : 'danger'} label={v.name} /></li>)}</ol>
        </Card>
        <ChartCard title="Vendor Resolution Times" subtitle="Average hours, fastest first" height={280}><Bars data={d.res} xKey="name" horizontal series={[{ key: 'hours', name: 'Hours', color: '#22D3EE' }]} /></ChartCard>
      </div>
      <DataModule
        coll="vendors" singular="Vendor" fields={fields} columns={columns} filters={filters} exportName="vendors" search={['name', 'service', 'contact', 'email']} defaultSort={{ key: 'name', dir: 'asc' }}
        blank={() => ({ name: '', service: '', contact: '', email: '', phone: '', slaTarget: 99, currentSla: 99, avgResolutionHrs: 0, status: 'Active' })}
        validate={(r) => (Number(r.slaTarget) > 100 || Number(r.currentSla) > 100 ? { currentSla: 'SLA percentages cannot exceed 100' } : null)}
        beforeSave={(r) => ({ ...r, slaTarget: Number(r.slaTarget), currentSla: Number(r.currentSla), avgResolutionHrs: Number(r.avgResolutionHrs) || 0 })}
      />
    </Page>
  );
}
