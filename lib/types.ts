export type Role = 'it_manager' | 'it_supervisor' | 'it_engineer' | 'auditor';

export const ROLES: { id: Role; label: string; desc: string }[] = [
  { id: 'it_manager', label: 'IT Manager', desc: 'Full control: data, settings, backups, resets and audit.' },
  { id: 'it_supervisor', label: 'IT Supervisor', desc: 'Operate every module, delete, import/export and review audit.' },
  { id: 'it_engineer', label: 'IT Support Engineer', desc: 'Create and update tickets, assets, RCA, maintenance and checklists.' },
  { id: 'auditor', label: 'Read Only Auditor', desc: 'View everything, export reports, review audit trail. No changes.' },
];
export const roleLabel = (r: Role) => ROLES.find((x) => x.id === r)?.label ?? r;

export type Collection = 'tickets' | 'rcas' | 'assets' | 'vendors' | 'maintenance' | 'onboarding' | 'offboarding' | 'roadmap';
export const COLLECTIONS: Collection[] = ['tickets', 'rcas', 'assets', 'vendors', 'maintenance', 'onboarding', 'offboarding', 'roadmap'];
export const COLLECTION_LABEL: Record<Collection, string> = {
  tickets: 'Ticket', rcas: 'RCA', assets: 'Asset', vendors: 'Vendor', maintenance: 'Maintenance task',
  onboarding: 'Onboarding record', offboarding: 'Offboarding record', roadmap: 'Roadmap item',
};

export interface Session { name: string; email?: string; role: Role; source: 'demo' | 'supabase' }

export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus = 'Open' | 'In Progress' | 'Pending' | 'Resolved' | 'Closed';

export interface Ticket {
  id: string; number: string; dateOpened: string; reportedBy: string; department: string; category: string;
  title: string; description: string; priority: Priority; status: TicketStatus; assignedTo: string;
  dateClosed: string; resolution: string; csat?: number;
}
export interface RCA {
  id: string; incidentNumber: string; date: string; system: string; affectedUsers: number; impact: string;
  why1: string; why2: string; why3: string; why4: string; why5: string; rootCause: string;
  category: 'People' | 'Process' | 'Technology' | 'Vendor' | 'Environment';
  corrective: string; preventive: string; lessons: string; status: 'Open' | 'In Review' | 'Closed';
}
export interface Asset {
  id: string; tag: string; type: string; brand: string; model: string; serial: string; assignedUser: string;
  department: string; location: string; dateIssued: string; warranty: string;
  condition: 'New' | 'Good' | 'Fair' | 'Poor'; status: 'Available' | 'Assigned' | 'Under Repair' | 'Retired' | 'Lost';
  verified: boolean;
}
export interface Vendor {
  id: string; name: string; service: string; contact: string; email: string; phone: string;
  slaTarget: number; currentSla: number; avgResolutionHrs: number; status: 'Active' | 'Under Review' | 'Inactive';
}
export interface Maintenance {
  id: string; asset: string; type: string; frequency: string; assignedTo: string; scheduled: string; completed: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Overdue';
}
export interface Checklist { id: string; employee: string; department: string; date: string; items: Record<string, boolean>; notes?: string }
export interface RoadmapItem { id: string; phase: 30 | 60 | 90; title: string; owner: string; done: boolean; doneDate?: string }

export interface KpiPoint {
  month: string; sla: number; csat: number; openTickets: number; resolutionHrs: number;
  assetAccuracy: number; vendorSla: number; pm: number; improvements: number;
}
export interface ActivityEntry { id: string; ts: string; actor: string; role: Role; type: string; message: string }
export interface AuditEntry {
  id: string; ts: string; actor: string; role: Role; action: string; entity: string; entityId?: string;
  summary: string; before?: any; after?: any; prevHash: string; hash: string;
}
export interface SysNotice { id: string; ts: string; severity: 'critical' | 'warning' | 'info'; title: string; detail: string }

export interface DB {
  version: number;
  tickets: Ticket[]; rcas: RCA[]; assets: Asset[]; vendors: Vendor[]; maintenance: Maintenance[];
  onboarding: Checklist[]; offboarding: Checklist[]; roadmap: RoadmapItem[];
  kpiHistory: KpiPoint[]; activity: ActivityEntry[]; audit: AuditEntry[]; sysNotices: SysNotice[]; readIds: string[];
}

export const ONBOARDING_ITEMS = ['Laptop', 'Email', 'Microsoft 365', 'VPN', 'Application Access', 'Printer Access', 'Shared Folder Access', 'IT Orientation'];
export const OFFBOARDING_ITEMS = ['Laptop Returned', 'Charger Returned', 'ID Returned', 'Accounts Disabled', 'Email Disabled', 'VPN Disabled', 'Inventory Updated'];
