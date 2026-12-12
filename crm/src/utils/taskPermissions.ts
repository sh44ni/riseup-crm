import type { PermissionScope } from '@/context/AuthContext';

export interface TaskAuthContext {
  userId?: number | string | null;
  isOwner: boolean;
  hasPermission: (perm: string, req?: 'own' | 'assigned' | 'all') => boolean;
  getScope: (perm: string) => PermissionScope;
}

interface TaskOwnershipFields {
  createdByUserId?: number | null;
  assignedToUserId?: number | null;
}

function normalizeUserId(userId?: number | string | null): number | null {
  if (userId === undefined || userId === null || String(userId).trim() === '') {
    return null;
  }
  const num = Number(userId);
  return Number.isNaN(num) ? null : num;
}

export function canCreateTask(auth: TaskAuthContext): boolean {
  return auth.isOwner || auth.hasPermission('tasks.create');
}

export function canEditTaskItem(
  task: TaskOwnershipFields,
  auth: TaskAuthContext
): boolean {
  if (auth.isOwner) return true;
  const scope = auth.getScope('tasks.edit');
  if (scope === 'all') return true;
  const uid = normalizeUserId(auth.userId);
  if (scope === 'assigned') {
    return uid !== null && (task.assignedToUserId === uid || task.createdByUserId === uid);
  }
  if (scope === 'own') {
    return uid !== null && task.createdByUserId === uid;
  }
  return auth.hasPermission('tasks.edit');
}

export function canAnyTaskDelete(auth: TaskAuthContext): boolean {
  return auth.isOwner || auth.hasPermission('tasks.delete');
}

export function canDeleteTaskItem(
  task: TaskOwnershipFields,
  auth: TaskAuthContext
): boolean {
  if (auth.isOwner) return true;
  const scope = auth.getScope('tasks.delete');
  if (scope === 'all') return true;
  const uid = normalizeUserId(auth.userId);
  if (scope === 'assigned') {
    return uid !== null && (task.assignedToUserId === uid || task.createdByUserId === uid);
  }
  if (scope === 'own') {
    return uid !== null && task.createdByUserId === uid;
  }
  return false;
}

export function canDeleteStickyNote(auth: TaskAuthContext): boolean {
  return auth.isOwner || auth.hasPermission('tasks.delete');
}
