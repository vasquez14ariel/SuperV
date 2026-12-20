import type { Collection, DB } from './types';
export { DEPTS as DEPARTMENTS, TECHS, PEOPLE } from './seed';

export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const TICKET_STATUSES = ['Open', 'In Progress', 'Pending', 'Resolved', 'Closed'] as const;
export const TICKET_CATEGORIES = ['Account', 'Network', 'Hardware', 'Software', 'Email', 'Access', 'Application', 'Security', 'Other'];
export const RCA_CATEGORIES = ['People', 'Process', 'Technology', 'Vendor', 'Environment'] as const;
export const RCA_STATUSES = ['Open', 'In Review', 'Closed'] as const;
export const ASSET_STATUSES = ['Available', 'Assigned', 'Under Repair', 'Retired', 'Lost'] as const;
export const ASSET_CONDITIONS = ['New', 'Good', 'Fair', 'Poor'] as const;
export const ASSET_TYPES = ['Laptop', 'Desktop', 'Monitor', 'Printer', 'Switch', 'Phone', 'Server', 'Router', 'Tablet', 'Other'];
export const VENDOR_STATUSES = ['Active', 'Under Review', 'Inactive'] as const;
export const MAINT_STATUSES = ['Scheduled', 'In Progress', 'Completed', 'Overdue'] as const;
export const FREQUENCIES = ['Weekly', 'Monthly', 'Quarterly', 'Semi-annual', 'Annual', 'One-time'] as const;
export const LOCATIONS = ['HQ Floor 1', 'HQ Floor 2', 'Branch A', 'Branch B', 'Warehouse', 'Server Room'];

export function identOf(coll: Collection, r: any): string {
  switch (coll) {
    case 'tickets': return r.number;
    case 'rcas': return r.incidentNumber;
    case 'assets': return r.tag;
    case 'vendors': return r.name;
    case 'maintenance': return `${r.asset} - ${r.type}`;
    case 'onboarding':
    case 'offboarding': return r.employee;
    case 'roadmap': return r.title;
  }
}

/** Next sequential reference such as INC-1065 or AST-2047. */
export function nextNumber(existing: string[], prefix: string, start: number): string {
  let max = start - 1;
  existing.forEach((s) => { const m = new RegExp(`^${prefix}(\\d+)$`).exec(s || ''); if (m) max = Math.max(max, +m[1]); });
  return `${prefix}${max + 1}`;
}
export const nextTicketNumber = (db: DB) => nextNumber(db.tickets.map((t) => t.number), 'INC-', 1001);
export const nextAssetTag = (db: DB) => nextNumber(db.assets.map((a) => a.tag), 'AST-', 2001);

/** Date of the next occurrence of a recurring maintenance task. */
export function nextOccurrence(frequency: string, from: string): string | null {
  const d = new Date(from + 'T00:00:00');
  const add: Record<string, [number, number]> = { Weekly: [0, 7], Monthly: [1, 0], Quarterly: [3, 0], 'Semi-annual': [6, 0], Annual: [12, 0] };
  const a = add[frequency];
  if (!a) return null;
  d.setMonth(d.getMonth() + a[0]); d.setDate(d.getDate() + a[1]);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function pick(o: any, keys: string[]) { const r: any = {}; keys.forEach((k) => (r[k] = o?.[k])); return r; }
export function changedKeys(a: any, b: any): string[] {
  return Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]));
}
