// Pure permission rules shared by the Edge Function `admin-users` and the frontend.
// The database enforces the same rules again via RLS and triggers.

export const PERMISSION_CODES = [
  'is_admin',
  'read_techniques',
  'write_techniques',
  'participate_exams',
  'create_exams',
  'read_news',
  'write_news',
  'read_events',
  'write_events',
  'edit_users',
  'write_tags',
  'experimental_features',
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

export type AdminUsersAction = 'create' | 'invite' | 'setPassword' | 'setEmail' | 'block' | 'unblock' | 'delete';

export type AdminUsersError =
  | 'unauthorized'
  | 'forbidden'
  | 'admin_only'
  | 'last_admin'
  | 'self_delete'
  | 'self_block'
  | 'invalid_input';

export const MIN_PASSWORD_LENGTH = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Applies permission implications for administrators, editing, and exam participation. */
export function expandPermissions(granted: Iterable<string>): PermissionCode[] {
  const set = new Set(granted);
  if (set.has('is_admin')) return [...PERMISSION_CODES];
  for (const code of [...set]) {
    if (code.startsWith('write_')) set.add(`read_${code.slice('write_'.length)}`);
    if (code === 'create_exams') set.add('participate_exams');
    if (code === 'write_tags') set.add('read_techniques');
  }
  return PERMISSION_CODES.filter((code) => set.has(code));
}

export interface ManageContext {
  callerId: string;
  callerPermissions: readonly string[];
  targetId?: string;
  targetIsAdmin?: boolean;
}

/** Whether the caller may edit (profile, rights, roles, password, e-mail) the target user. */
export function canManageUser({ callerId, callerPermissions, targetId, targetIsAdmin }: ManageContext): boolean {
  const isAdmin = callerPermissions.includes('is_admin');
  if (targetIsAdmin && !isAdmin) return false;
  if (targetId && targetId === callerId) return true;
  return isAdmin || callerPermissions.includes('edit_users');
}

/** Whether the caller may grant or revoke the given permission for the target. */
export function canAssignPermission(code: string, context: ManageContext): boolean {
  if (!canManageUser({ ...context, targetId: undefined })) return false;
  if (code === 'is_admin') return context.callerPermissions.includes('is_admin');
  return true;
}

export interface AuthorizeInput extends ManageContext {
  action: AdminUsersAction;
  adminCount?: number;
  email?: string;
  password?: string;
  name?: string;
}

/** Returns null if the action is allowed, otherwise an error code. */
export function authorizeAdminUsers(input: AuthorizeInput): AdminUsersError | null {
  const { action, callerId, callerPermissions, targetId, targetIsAdmin } = input;
  if (!callerId) return 'unauthorized';
  const canEditUsers = callerPermissions.includes('is_admin') || callerPermissions.includes('edit_users');
  if (!canEditUsers) return 'forbidden';

  if (action === 'invite') {
    return targetId && input.email && EMAIL.test(input.email) ? null : 'invalid_input';
  }
  if (action === 'create') return input.email && EMAIL.test(input.email) && Boolean(input.name?.trim()) ? null : 'invalid_input';
  if (!targetId) return 'invalid_input';
  if ((action === 'block' || action === 'unblock') && targetId === callerId) return 'self_block';
  if (targetIsAdmin && !callerPermissions.includes('is_admin')) return 'admin_only';

  switch (action) {
    case 'setPassword':
      return (input.password?.length ?? 0) >= MIN_PASSWORD_LENGTH ? null : 'invalid_input';
    case 'setEmail':
      return input.email && EMAIL.test(input.email) ? null : 'invalid_input';
    case 'delete':
      if (targetId === callerId) return 'self_delete';
      if (targetIsAdmin && (input.adminCount ?? 0) <= 1) return 'last_admin';
      return null;
    case 'block':
    case 'unblock':
      return null;
    default:
      return 'invalid_input';
  }
}

export const ERROR_STATUS: Record<AdminUsersError, number> = {
  unauthorized: 401,
  forbidden: 403,
  admin_only: 403,
  last_admin: 409,
  self_delete: 409,
  self_block: 409,
  invalid_input: 400,
};
