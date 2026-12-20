import type { DB, Ticket, Asset, Maintenance, Checklist } from './types';
import { ONBOARDING_ITEMS } from './types';
import { daysFromNow, hoursBetween, pct, todayStr } from './utils';

export const SLA_HOURS: Record<string, number> = { Critical: 4, High: 8, Medium: 24, Low: 72 };
const isDone = (t: Ticket) => t.status === 'Resolved' || t.status === 'Closed';

export const ticketMet = (t: Ticket) => (t.dateClosed ? hoursBetween(t.dateOpened, t.dateClosed) <= SLA_HOURS[t.priority] : null);

export function maintenanceStatus(m: Maintenance): Maintenance['status'] {
  if (m.completed || m.status === 'Completed') return 'Completed';
  if (m.scheduled < todayStr()) return 'Overdue';
  return m.status === 'Overdue' ? 'Scheduled' : m.status;
}

export function checklistPct(c: Checklist) {
  const v = Object.values(c.items);
  return pct(v.filter(Boolean).length, v.length);
}

export function computeKpis(db: DB) {
  const t = db.tickets;
  const done = t.filter(isDone);
  const closedWithDates = done.filter((x) => x.dateClosed);
  const met = closedWithDates.filter((x) => ticketMet(x));
  const resolution = closedWithDates.length ? closedWithDates.reduce((s, x) => s + hoursBetween(x.dateOpened, x.dateClosed), 0) / closedWithDates.length : 0;
  const rated = t.filter((x) => x.csat);
  const csat = rated.length ? rated.reduce((s, x) => s + (x.csat || 0), 0) / rated.length : 0;
  const active = db.assets.filter((a) => a.status !== 'Retired');
  const accuracy = pct(active.filter((a) => a.verified && a.status !== 'Lost').length, active.length);
  const vendors = db.vendors.filter((v) => v.status !== 'Inactive');
  const vendorSla = vendors.length ? vendors.reduce((s, v) => s + v.currentSla, 0) / vendors.length : 0;
  const pmAll = db.maintenance.filter((m) => m.scheduled <= todayStr() || m.completed);
  const pm = pct(pmAll.filter((m) => maintenanceStatus(m) === 'Completed').length, pmAll.length);
  const open = t.filter((x) => !isDone(x));
  return {
    sla: pct(met.length, closedWithDates.length), open: open.length, closed: done.length,
    backlog: open.filter((x) => (Date.now() - new Date(x.dateOpened).getTime()) / 86400000 > 7).length,
    resolution: Math.round(resolution * 10) / 10, csat: Math.round(csat * 100) / 100, accuracy,
    vendorSla: Math.round(vendorSla * 10) / 10, pm,
    critical: open.filter((x) => x.priority === 'Critical').length,
  };
}

export function ticketsByMonth(db: DB, months = 6) {
  const out: { month: string; opened: number; closed: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const inMonth = (s: string) => { if (!s) return false; const x = new Date(s); return `${x.getFullYear()}-${x.getMonth()}` === key; };
    out.push({ month: d.toLocaleDateString(undefined, { month: 'short' }), opened: db.tickets.filter((t) => inMonth(t.dateOpened)).length, closed: db.tickets.filter((t) => inMonth(t.dateClosed)).length });
  }
  return out;
}

export function countBy<T>(list: T[], fn: (x: T) => string) {
  const m = new Map<string, number>();
  list.forEach((x) => { const k = fn(x) || 'Unspecified'; m.set(k, (m.get(k) || 0) + 1); });
  return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function slaByPriority(db: DB) {
  return ['Critical', 'High', 'Medium', 'Low'].map((p) => {
    const l = db.tickets.filter((t) => t.priority === p && t.dateClosed);
    return { name: p, target: 95, actual: pct(l.filter((t) => ticketMet(t)).length, l.length) };
  });
}

export const warrantyExpiring = (a: Asset, days = 90) => a.status !== 'Retired' && !!a.warranty && daysFromNow(a.warranty) >= 0 && daysFromNow(a.warranty) <= days;

export function buildNotices(db: DB) {
  const n: { id: string; severity: 'critical' | 'warning' | 'info'; title: string; detail: string }[] = [];
  db.tickets.filter((t) => !isDone(t) && t.priority === 'Critical').forEach((t) => n.push({ id: `crit-${t.id}-${t.status}`, severity: 'critical', title: `Critical ticket open: ${t.number}`, detail: t.title }));
  db.maintenance.filter((m) => maintenanceStatus(m) === 'Overdue').forEach((m) => n.push({ id: `pm-${m.id}`, severity: 'warning', title: 'Maintenance overdue', detail: `${m.asset} - ${m.type} (was due ${m.scheduled})` }));
  db.assets.filter((a) => warrantyExpiring(a, 30)).forEach((a) => n.push({ id: `war-${a.id}`, severity: 'warning', title: `Warranty expiring: ${a.tag}`, detail: `${a.brand} ${a.model} expires ${a.warranty}` }));
  db.vendors.filter((v) => v.currentSla < v.slaTarget).forEach((v) => n.push({ id: `ven-${v.id}-${v.currentSla}`, severity: 'warning', title: `Vendor below SLA: ${v.name}`, detail: `${v.currentSla}% vs ${v.slaTarget}% target` }));
  db.rcas.filter((r) => r.status === 'Open').forEach((r) => n.push({ id: `rca-${r.id}`, severity: 'info', title: `RCA open: ${r.incidentNumber}`, detail: r.system }));
  db.onboarding.filter((c) => checklistPct(c) < 100 && c.date <= todayStr()).forEach((c) => n.push({ id: `on-${c.id}-${checklistPct(c)}`, severity: 'info', title: `Onboarding incomplete: ${c.employee}`, detail: `${checklistPct(c)}% of ${ONBOARDING_ITEMS.length} items done` }));
  const rank = { critical: 0, warning: 1, info: 2 };
  return n.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
