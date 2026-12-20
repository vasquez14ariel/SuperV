'use client';
import React, { useMemo } from 'react';
import { BadgeCheck, Package } from 'lucide-react';
import { useStore } from '@/lib/store';
import { ASSET_CONDITIONS, ASSET_STATUSES, ASSET_TYPES, DEPARTMENTS, LOCATIONS, nextAssetTag } from '@/lib/entities';
import { countBy, warrantyExpiring } from '@/lib/metrics';
import { daysFromNow, fmtDate } from '@/lib/utils';
import { DataModule, type ColDef, type FieldDef, type FilterDef } from '@/components/DataModule';
import { Bars, ChartCard, Donut, STATUS_COLORS } from '@/components/Charts';
import { Badge, Button, Page, PageHeader, StatTile, statusTone } from '@/components/ui';

const fields: FieldDef[] = [
  { key: 'tag', label: 'Asset Tag', required: true, group: 'Identity' },
  { key: 'type', label: 'Device Type', type: 'select', options: ASSET_TYPES, required: true },
  { key: 'brand', label: 'Brand', required: true },
  { key: 'model', label: 'Model', required: true },
  { key: 'serial', label: 'Serial Number', required: true },
  { key: 'status', label: 'Status', type: 'select', options: ASSET_STATUSES, required: true, group: 'Assignment' },
  { key: 'assignedUser', label: 'Assigned User' },
  { key: 'department', label: 'Department', type: 'select', options: DEPARTMENTS, required: true },
  { key: 'location', label: 'Location', type: 'select', options: LOCATIONS, required: true },
  { key: 'dateIssued', label: 'Date Issued', type: 'date' },
  { key: 'warranty', label: 'Warranty Expiration', type: 'date', group: 'Lifecycle' },
  { key: 'condition', label: 'Condition', type: 'select', options: ASSET_CONDITIONS, required: true },
];
const columns: ColDef[] = [
  { key: 'tag', label: 'Tag', render: (r) => <span className="font-mono text-xs font-semibold text-accent">{r.tag}</span> },
  { key: 'model', label: 'Device', render: (r) => <div><div className="font-medium">{r.brand} {r.model}</div><div className="text-xs text-muted">{r.type} · {r.serial}</div></div> },
  { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  { key: 'assignedUser', label: 'Assigned to', hide: 'md' },
  { key: 'department', label: 'Department', hide: 'lg' },
  { key: 'location', label: 'Location', hide: 'xl' },
  { key: 'warranty', label: 'Warranty', hide: 'sm', render: (r) => { const d = r.warranty ? daysFromNow(r.warranty) : null; return <span className="whitespace-nowrap">{fmtDate(r.warranty)} {warrantyExpiring(r, 90) && <Badge tone="warning" className="ml-1">{d}d</Badge>}{d != null && d < 0 && r.status !== 'Retired' && <Badge tone="danger" className="ml-1">expired</Badge>}</span>; } },
  { key: 'verified', label: 'Verified', hide: 'lg', value: (r) => (r.verified ? 1 : 0), render: (r) => (r.verified ? <BadgeCheck className="h-4 w-4 text-success" aria-label="Verified" /> : <span className="text-xs text-warning">Needs audit</span>) },
];
const filters: FilterDef[] = [
  { key: 'status', label: 'Status', options: ASSET_STATUSES }, { key: 'type', label: 'Type', options: ASSET_TYPES },
  { key: 'department', label: 'Department', options: DEPARTMENTS }, { key: 'location', label: 'Location', options: LOCATIONS },
];

export default function AssetsPage() {
  const { db, can, update, toast } = useStore();
  const d = useMemo(() => ({ dept: countBy(db.assets, (a) => a.department), status: countBy(db.assets, (a) => a.status) }), [db.assets]);
  const n = (s: string) => db.assets.filter((a) => a.status === s).length;
  return (
    <Page>
      <PageHeader eyebrow="Section 5" title="IT Asset Management" icon={Package} subtitle="Track every device from issue to retirement, with warranty alerts and a verified-record audit flag." />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile label="Total assets" value={db.assets.length} tone="neutral" /><StatTile label="Assigned" value={n('Assigned')} /><StatTile label="Available" value={n('Available')} tone="success" />
        <StatTile label="Warranty expiring" value={db.assets.filter((a) => warrantyExpiring(a, 90)).length} tone="warning" hint="Within 90 days" /><StatTile label="Under repair / lost" value={`${n('Under Repair')} / ${n('Lost')}`} tone="danger" />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Assets by Department" height={250}><Bars data={d.dept} xKey="name" series={[{ key: 'value', name: 'Assets', color: '#3B82F6' }]} /></ChartCard>
        <ChartCard title="Assets by Status" height={250}><Donut data={d.status} colors={STATUS_COLORS} center="assets" /></ChartCard>
      </div>
      <DataModule
        coll="assets" singular="Asset" fields={fields} columns={columns} filters={filters} exportName="assets" search={['tag', 'brand', 'model', 'serial', 'assignedUser', 'department', 'location']}
        defaultSort={{ key: 'tag', dir: 'asc' }}
        blank={(x) => ({ tag: nextAssetTag(x), type: 'Laptop', brand: '', model: '', serial: '', assignedUser: '', department: DEPARTMENTS[0], location: LOCATIONS[0], dateIssued: '', warranty: '', condition: 'New', status: 'Available', verified: true })}
        validate={(r, orig) => {
          const e: Record<string, string> = {};
          if (db.assets.some((a) => a.tag.toLowerCase() === String(r.tag).trim().toLowerCase() && a.id !== orig?.id)) e.tag = 'Asset tag already exists';
          if (db.assets.some((a) => a.serial.toLowerCase() === String(r.serial).trim().toLowerCase() && a.id !== orig?.id)) e.serial = 'Serial number already registered';
          if (r.status === 'Assigned' && !String(r.assignedUser).trim()) e.assignedUser = 'Required when the asset is assigned';
          return e;
        }}
        beforeSave={(r) => ({ ...r, tag: String(r.tag).trim(), serial: String(r.serial).trim(), assignedUser: r.status === 'Available' || r.status === 'Retired' ? '' : r.assignedUser, dateIssued: r.status === 'Assigned' && !r.dateIssued ? new Date().toISOString().slice(0, 10) : r.dateIssued, verified: r.verified ?? true })}
        rowActions={(r) => can('edit', 'assets') && !r.verified ? <Button size="sm" variant="ghost" onClick={() => { update('assets', r.id, { verified: true }); toast(`${r.tag} marked verified.`, 'success'); }} title="Mark as physically verified"><BadgeCheck className="h-4 w-4" /> Verify</Button> : null}
      />
    </Page>
  );
}
