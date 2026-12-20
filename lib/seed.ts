import type { DB, Ticket, RCA, Asset, Vendor, Maintenance, Checklist, RoadmapItem, KpiPoint, Priority, TicketStatus } from './types';
import { ONBOARDING_ITEMS, OFFBOARDING_ITEMS } from './types';
import { localDate } from './utils';

export const DB_VERSION = 1;

// Deterministic PRNG so seed data is stable between loads.
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
const DAY = 86400000;
const dayOffset = (n: number) => localDate(new Date(Date.now() + n * DAY));

export const DEPTS = ['Finance', 'HR', 'Sales', 'Operations', 'Marketing', 'Engineering', 'Customer Service', 'Legal'];
export const PEOPLE = ['Maria Santos', 'John Reyes', 'Ana Cruz', 'Mark Villanueva', 'Liza Ramos', 'Paolo Garcia', 'Carla Mendoza', 'Ben Aquino', 'Rhea Flores', 'Dan Navarro', 'Joy Bautista', 'Eric Tan'];
export const TECHS = ['Ariel Vasquez', 'Kevin Dela Cruz', 'Sofia Lim', 'Marco Pineda'];
const ISSUES: [string, string][] = [
  ['Password reset request', 'Account'], ['VPN connection failing', 'Network'], ['Printer offline', 'Hardware'], ['Outlook not syncing', 'Email'],
  ['Laptop running slow', 'Hardware'], ['Wi-Fi drops in meeting room', 'Network'], ['Cannot access shared folder', 'Access'], ['Teams audio not working', 'Software'],
  ['ERP login error', 'Application'], ['New software install request', 'Software'], ['Monitor flickering', 'Hardware'], ['MFA token reset', 'Account'],
];

function tickets(): Ticket[] {
  const r = rng(7);
  const out: Ticket[] = [];
  const prios: Priority[] = ['Low', 'Medium', 'High', 'Critical'];
  for (let i = 0; i < 64; i++) {
    const age = Math.floor(r() * 150);
    const [title, category] = ISSUES[Math.floor(r() * ISSUES.length)];
    const pr = prios[r() < 0.35 ? 0 : r() < 0.6 ? 1 : r() < 0.85 ? 2 : 3];
    const open = new Date(Date.now() - age * DAY - Math.floor(r() * 8) * 3600000);
    let status: TicketStatus;
    const x = r();
    if (age > 14) status = x < 0.88 ? (x < 0.5 ? 'Closed' : 'Resolved') : x < 0.94 ? 'Pending' : 'In Progress';
    else status = x < 0.35 ? 'Open' : x < 0.6 ? 'In Progress' : x < 0.7 ? 'Pending' : x < 0.85 ? 'Resolved' : 'Closed';
    const done = status === 'Resolved' || status === 'Closed';
    const hrs = pr === 'Critical' ? 0.8 + r() * 3.6 : pr === 'High' ? 2 + r() * 6.8 : pr === 'Medium' ? 4 + r() * 21 : 8 + r() * 66;
    const closed = done ? new Date(open.getTime() + hrs * 3600000).toISOString() : '';
    out.push({
      id: `t${i + 1}`, number: `INC-${String(1001 + i)}`, dateOpened: open.toISOString(), reportedBy: PEOPLE[Math.floor(r() * PEOPLE.length)],
      department: DEPTS[Math.floor(r() * DEPTS.length)], category, title, description: `${title}. User reports the issue is impacting daily work.`, priority: pr, status,
      assignedTo: TECHS[Math.floor(r() * TECHS.length)], dateClosed: closed, resolution: done ? 'Issue diagnosed and resolved; user confirmed.' : '',
      csat: done ? Math.min(5, Math.max(3, Math.round(3.6 + r() * 1.6))) : undefined,
    });
  }
  return out.sort((a, b) => b.dateOpened.localeCompare(a.dateOpened));
}

function rcas(): RCA[] {
  const base = (n: number, o: Partial<RCA>): RCA => ({
    id: `r${n}`, incidentNumber: `INC-${900 + n}`, date: dayOffset(-n * 9), system: '', affectedUsers: 0, impact: '',
    why1: '', why2: '', why3: '', why4: '', why5: '', rootCause: '', category: 'Technology', corrective: '', preventive: '', lessons: '', status: 'Closed', ...o,
  });
  return [
    base(1, { system: 'Core Network Switch', affectedUsers: 140, impact: 'Head office offline for 45 minutes', why1: 'Core switch rebooted unexpectedly', why2: 'Firmware memory leak', why3: 'Firmware was 3 versions behind', why4: 'No patch calendar for network gear', why5: 'Network devices excluded from patch policy', rootCause: 'Network firmware not covered by patch management', category: 'Process', corrective: 'Upgraded firmware on all switches', preventive: 'Quarterly network patch window added to calendar', lessons: 'Infrastructure devices need the same patch discipline as servers.', status: 'Closed' }),
    base(2, { system: 'Email (Microsoft 365)', affectedUsers: 60, impact: 'Delayed email delivery for Sales', why1: 'Mail flow rule looped messages', why2: 'Rule changed without testing', why3: 'No change approval for mail rules', why4: 'Change process only covers servers', why5: 'Policy scope too narrow', rootCause: 'Untested change to mail flow rules', category: 'People', corrective: 'Rule rolled back', preventive: 'Add M365 config to change control', lessons: 'Test in a pilot group first.', status: 'Closed' }),
    base(3, { system: 'ERP', affectedUsers: 85, impact: 'ERP slow during month-end close', why1: 'Database CPU at 100%', why2: 'Unindexed report query', why3: 'Vendor release added new report', why4: 'No performance test on release', why5: 'Vendor UAT excluded load testing', rootCause: 'Vendor release shipped without load testing', category: 'Vendor', corrective: 'Index added by vendor', preventive: 'Require load test sign-off in vendor SLA', lessons: 'Make performance testing a contractual deliverable.', status: 'Closed' }),
    base(4, { system: 'Server Room', affectedUsers: 30, impact: 'Two servers shut down on thermal alarm', why1: 'Room temperature exceeded 32C', why2: 'CRAC unit failed', why3: 'Filter clogged, no alert raised', why4: 'No temperature monitoring', why5: 'Monitoring never budgeted', rootCause: 'No environmental monitoring in server room', category: 'Environment', corrective: 'CRAC repaired', preventive: 'Install temperature sensors with alerting', lessons: 'Environmental alerts are as important as system alerts.', status: 'In Review' }),
    base(5, { system: 'VPN Gateway', affectedUsers: 40, impact: 'Remote staff unable to connect', why1: 'VPN certificate expired', why2: 'Renewal reminder went to a former employee', why3: 'Certificate owner not updated at offboarding', why4: 'Offboarding lacks service-ownership check', why5: 'No owner register for certificates', rootCause: 'Certificate ownership not tracked through offboarding', category: 'Process', corrective: 'Certificate renewed', preventive: 'Certificate register with shared mailbox owner', lessons: 'Never tie alerts to individuals.', status: 'Open' }),
  ];
}

const ASSET_SPECS: [string, string, string][] = [
  ['Laptop', 'Dell', 'Latitude 5440'], ['Laptop', 'Lenovo', 'ThinkPad T14'], ['Laptop', 'HP', 'EliteBook 840'], ['Desktop', 'Dell', 'OptiPlex 7010'],
  ['Monitor', 'Dell', 'P2422H'], ['Printer', 'HP', 'LaserJet M404'], ['Switch', 'Cisco', 'Catalyst 2960'], ['Phone', 'Samsung', 'Galaxy A54'],
];
function assets(): Asset[] {
  const r = rng(21);
  const statuses: Asset['status'][] = ['Assigned', 'Assigned', 'Assigned', 'Assigned', 'Available', 'Available', 'Under Repair', 'Retired', 'Lost'];
  return Array.from({ length: 46 }, (_, i) => {
    const [type, brand, model] = ASSET_SPECS[i % ASSET_SPECS.length];
    const status = statuses[Math.floor(r() * statuses.length)];
    const assigned = status === 'Assigned';
    return {
      id: `a${i + 1}`, tag: `AST-${String(2001 + i)}`, type, brand, model, serial: `SN${Math.floor(r() * 9e7 + 1e7)}`,
      assignedUser: assigned ? PEOPLE[Math.floor(r() * PEOPLE.length)] : '', department: DEPTS[Math.floor(r() * DEPTS.length)],
      location: ['HQ Floor 1', 'HQ Floor 2', 'Branch A', 'Branch B', 'Warehouse'][Math.floor(r() * 5)],
      dateIssued: assigned ? dayOffset(-Math.floor(r() * 700)) : '', warranty: dayOffset(Math.floor(r() * 900) - 120),
      condition: (['New', 'Good', 'Good', 'Fair', 'Poor'] as const)[Math.floor(r() * 5)], status, verified: r() < 0.94,
    };
  });
}

const VENDORS: Vendor[] = [
  { id: 'v1', name: 'NetSecure Solutions', service: 'Network & Firewall Support', contact: 'Ramon Cruz', email: 'support@netsecure.example', phone: '+63 2 8123 4567', slaTarget: 99.5, currentSla: 99.7, avgResolutionHrs: 3.2, status: 'Active' },
  { id: 'v2', name: 'CloudWorks 365', service: 'Microsoft 365 Licensing', contact: 'Tina Lopez', email: 'helpdesk@cloudworks.example', phone: '+63 917 555 0142', slaTarget: 99, currentSla: 97.8, avgResolutionHrs: 5.6, status: 'Active' },
  { id: 'v3', name: 'PrintPro Services', service: 'Printer Maintenance', contact: 'Gil Santos', email: 'service@printpro.example', phone: '+63 2 8765 4321', slaTarget: 95, currentSla: 92.4, avgResolutionHrs: 18.5, status: 'Under Review' },
  { id: 'v4', name: 'DataVault Backup', service: 'Offsite Backup', contact: 'Nina Ocampo', email: 'ops@datavault.example', phone: '+63 2 8555 0101', slaTarget: 99.9, currentSla: 99.95, avgResolutionHrs: 1.8, status: 'Active' },
  { id: 'v5', name: 'SwiftISP', service: 'Internet Connectivity', contact: 'Ed Ramos', email: 'noc@swiftisp.example', phone: '+63 2 8999 0000', slaTarget: 99.5, currentSla: 98.9, avgResolutionHrs: 6.4, status: 'Active' },
  { id: 'v6', name: 'ERP Partners Inc.', service: 'ERP Application Support', contact: 'Hannah Uy', email: 'support@erppartners.example', phone: '+63 917 555 0199', slaTarget: 97, currentSla: 96.1, avgResolutionHrs: 9.3, status: 'Active' },
];

function maintenance(): Maintenance[] {
  const items: Omit<Maintenance, 'id'>[] = [
    { asset: 'AST-2007 Core Switch', type: 'Firmware update', frequency: 'Quarterly', assignedTo: 'Marco Pineda', scheduled: dayOffset(-40), completed: dayOffset(-38), status: 'Completed' },
    { asset: 'Server Room UPS', type: 'Battery test', frequency: 'Quarterly', assignedTo: 'Kevin Dela Cruz', scheduled: dayOffset(-25), completed: dayOffset(-25), status: 'Completed' },
    { asset: 'Backup NAS', type: 'Restore test', frequency: 'Monthly', assignedTo: 'Sofia Lim', scheduled: dayOffset(-12), completed: dayOffset(-11), status: 'Completed' },
    { asset: 'Firewall Cluster', type: 'Rule review', frequency: 'Monthly', assignedTo: 'Marco Pineda', scheduled: dayOffset(-6), completed: '', status: 'Overdue' },
    { asset: 'Printers (HQ)', type: 'Cleaning & toner audit', frequency: 'Monthly', assignedTo: 'Kevin Dela Cruz', scheduled: dayOffset(-3), completed: '', status: 'Overdue' },
    { asset: 'Wi-Fi Access Points', type: 'Signal survey', frequency: 'Semi-annual', assignedTo: 'Sofia Lim', scheduled: dayOffset(4), completed: '', status: 'Scheduled' },
    { asset: 'Server Room', type: 'Temperature sensor check', frequency: 'Monthly', assignedTo: 'Ariel Vasquez', scheduled: dayOffset(9), completed: '', status: 'Scheduled' },
    { asset: 'Windows Servers', type: 'Patch cycle', frequency: 'Monthly', assignedTo: 'Marco Pineda', scheduled: dayOffset(14), completed: '', status: 'Scheduled' },
    { asset: 'Laptop Fleet', type: 'Antivirus & disk health', frequency: 'Quarterly', assignedTo: 'Kevin Dela Cruz', scheduled: dayOffset(21), completed: '', status: 'Scheduled' },
    { asset: 'VPN Gateway', type: 'Certificate check', frequency: 'Quarterly', assignedTo: 'Ariel Vasquez', scheduled: dayOffset(2), completed: '', status: 'In Progress' },
  ];
  return items.map((m, i) => ({ id: `m${i + 1}`, ...m }));
}

const checklist = (items: string[], done: number): Record<string, boolean> => Object.fromEntries(items.map((k, i) => [k, i < done]));
const onboarding = (): Checklist[] => [
  { id: 'on1', employee: 'Patricia Gomez', department: 'Finance', date: dayOffset(-3), items: checklist(ONBOARDING_ITEMS, 8) },
  { id: 'on2', employee: 'Luis Ortega', department: 'Sales', date: dayOffset(-1), items: checklist(ONBOARDING_ITEMS, 5) },
  { id: 'on3', employee: 'Grace Yu', department: 'Engineering', date: dayOffset(3), items: checklist(ONBOARDING_ITEMS, 2) },
];
const offboarding = (): Checklist[] => [
  { id: 'off1', employee: 'Victor Salazar', department: 'Operations', date: dayOffset(-5), items: checklist(OFFBOARDING_ITEMS, 7) },
  { id: 'off2', employee: 'Nina Castillo', department: 'Marketing', date: dayOffset(2), items: checklist(OFFBOARDING_ITEMS, 3) },
];

const roadmap = (): RoadmapItem[] => {
  const mk = (phase: 30 | 60 | 90, list: [string, boolean][]) => list.map(([title, done], i) => ({ id: `rm${phase}-${i}`, phase, title, owner: 'Ariel Vasquez', done, doneDate: done ? dayOffset(-10) : undefined }));
  return [
    ...mk(30, [['Complete infrastructure and application inventory', true], ['Meet every department head', true], ['Audit the ticket backlog and categories', true], ['Review vendor contracts and SLAs', true], ['Map backup and DR status', false]]),
    ...mk(60, [['Define ticket priority and SLA standard', true], ['Publish onboarding and offboarding SOPs', true], ['Create the RCA template and review cadence', false], ['Set up preventive maintenance calendar', false], ['Introduce knowledge base articles', false]]),
    ...mk(90, [['Reach 95% SLA compliance', false], ['Raise CSAT above 4.5', false], ['Bring asset accuracy to 98%', false], ['Automate weekly executive report', false], ['Present quarterly improvement review', false]]),
  ];
};

function kpiHistory(): KpiPoint[] {
  const r = rng(99);
  const out: KpiPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const t = (11 - i) / 11;
    out.push({
      month: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
      sla: Math.round((88 + t * 7 + r() * 2) * 10) / 10, csat: Math.round((4.0 + t * 0.5 + r() * 0.15) * 100) / 100,
      openTickets: Math.round(46 - t * 14 + r() * 6), resolutionHrs: Math.round((22 - t * 8 + r() * 2) * 10) / 10,
      assetAccuracy: Math.round((90 + t * 6 + r()) * 10) / 10, vendorSla: Math.round((94 + t * 3 + r()) * 10) / 10,
      pm: Math.round((70 + t * 20 + r() * 3) * 10) / 10, improvements: Math.round(1 + t * 5 + r() * 2),
    });
  }
  return out;
}

export function buildSeed(): DB {
  return {
    version: DB_VERSION, tickets: tickets(), rcas: rcas(), assets: assets(), vendors: VENDORS, maintenance: maintenance(),
    onboarding: onboarding(), offboarding: offboarding(), roadmap: roadmap(), kpiHistory: kpiHistory(),
    activity: [], audit: [], sysNotices: [], readIds: [],
  };
}
