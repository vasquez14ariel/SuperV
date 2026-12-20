import type { Collection, Role } from './types';

export type Action = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'import' | 'backup' | 'viewAudit' | 'manageSettings' | 'resetData';

const ALL: Action[] = ['view', 'create', 'edit', 'delete', 'export', 'import', 'backup', 'viewAudit', 'manageSettings', 'resetData'];

export const MATRIX: Record<Role, Action[]> = {
  it_manager: ALL,
  it_supervisor: ['view', 'create', 'edit', 'delete', 'export', 'import', 'backup', 'viewAudit'],
  it_engineer: ['view', 'create', 'edit', 'export'],
  auditor: ['view', 'export', 'viewAudit'],
};

/** Engineers can work operational modules but not vendors or the improvement roadmap. */
const ENGINEER_WRITE: Collection[] = ['tickets', 'assets', 'maintenance', 'onboarding', 'offboarding', 'rcas'];

export function can(role: Role, action: Action, coll?: Collection): boolean {
  if (!MATRIX[role]?.includes(action)) return false;
  if (role === 'it_engineer' && coll && (action === 'create' || action === 'edit') && !ENGINEER_WRITE.includes(coll)) return false;
  return true;
}

export const ACTION_LABEL: Record<Action, string> = {
  view: 'View data', create: 'Create records', edit: 'Edit records', delete: 'Delete records', export: 'Export CSV / PDF / JSON',
  import: 'Import / restore database', backup: 'Create & manage backups', viewAudit: 'View audit trail',
  manageSettings: 'Manage settings & roles', resetData: 'Reset / clear database',
};
