import { describe, expect, it } from 'vitest';
import {
  authorizeAdminUsers,
  canAssignPermission,
  canManageUser,
  expandPermissions,
  PERMISSION_CODES,
} from '../../supabase/functions/admin-users/rules.ts';

const editor = { callerId: 'u1', callerPermissions: ['edit_users'] };
const admin = { callerId: 'a1', callerPermissions: [...PERMISSION_CODES] };

describe('expandPermissions', () => {
  it('applies write → read, create_exams → participate_exams and is_admin → all', () => {
    expect(expandPermissions(['write_techniques'])).toEqual(['read_techniques', 'write_techniques']);
    expect(expandPermissions(['write_tags'])).toEqual(['read_techniques', 'write_tags']);
    expect(expandPermissions(['create_exams'])).toEqual(['participate_exams', 'create_exams']);
    expect(expandPermissions(['is_admin'])).toEqual([...PERMISSION_CODES]);
    expect(expandPermissions(['unknown'])).toEqual([]);
  });
});

describe('canManageUser', () => {
  it('lets edit_users manage normal users but only read admins', () => {
    expect(canManageUser({ ...editor, targetId: 'u2' })).toBe(true);
    expect(canManageUser({ ...editor, targetId: 'a1', targetIsAdmin: true })).toBe(false);
    expect(canManageUser({ ...admin, targetId: 'a2', targetIsAdmin: true })).toBe(true);
  });

  it('lets everyone edit their own profile', () => {
    expect(canManageUser({ callerId: 'u3', callerPermissions: ['read_techniques'], targetId: 'u3' })).toBe(true);
    expect(canManageUser({ callerId: 'u3', callerPermissions: ['read_techniques'], targetId: 'u4' })).toBe(false);
  });

  it('allows granting every permission except is_admin to edit_users', () => {
    expect(canAssignPermission('write_news', { ...editor, targetId: 'u2' })).toBe(true);
    expect(canAssignPermission('is_admin', { ...editor, targetId: 'u2' })).toBe(false);
    expect(canAssignPermission('is_admin', { ...admin, targetId: 'u2' })).toBe(true);
  });
});

describe('authorizeAdminUsers', () => {
  it('rejects callers without edit_users', () => {
    expect(authorizeAdminUsers({ action: 'invite', callerId: 'u1', callerPermissions: ['read_news'], targetId: 'u2', email: 'x@example.com' })).toBe('forbidden');
    expect(authorizeAdminUsers({ action: 'invite', callerId: '', callerPermissions: [], targetId: 'u2', email: 'x@example.com' })).toBe('unauthorized');
  });

  it('validates input', () => {
    expect(authorizeAdminUsers({ ...editor, action: 'invite', targetId: 'u2', email: 'no-mail' })).toBe('invalid_input');
    expect(authorizeAdminUsers({ ...editor, action: 'invite', targetId: 'u2', email: 'new@example.com' })).toBeNull();
    expect(authorizeAdminUsers({ ...editor, action: 'invite', email: 'new@example.com' })).toBe('invalid_input');
    expect(authorizeAdminUsers({ ...editor, action: 'create', email: 'new@example.com', name: 'New User' })).toBeNull();
    expect(authorizeAdminUsers({ ...editor, action: 'create', email: 'new@example.com' })).toBe('invalid_input');
    expect(authorizeAdminUsers({ ...editor, action: 'setPassword', targetId: 'u2', password: 'short' })).toBe('invalid_input');
    expect(authorizeAdminUsers({ ...editor, action: 'setPassword', targetId: 'u2', password: 'a-long-password' })).toBeNull();
  });

  it('only admins change admins, and the last admin is protected', () => {
    expect(authorizeAdminUsers({ ...editor, action: 'setPassword', targetId: 'a1', targetIsAdmin: true, password: 'a-long-password' })).toBe('admin_only');
    expect(authorizeAdminUsers({ ...admin, action: 'delete', targetId: 'a2', targetIsAdmin: true, adminCount: 1 })).toBe('last_admin');
    expect(authorizeAdminUsers({ ...admin, action: 'delete', targetId: 'a2', targetIsAdmin: true, adminCount: 2 })).toBeNull();
    expect(authorizeAdminUsers({ ...admin, action: 'delete', targetId: 'a1', adminCount: 2 })).toBe('self_delete');
  });

  it('lets user managers block normal users but not themselves or admins', () => {
    expect(authorizeAdminUsers({ callerId: 'u2', callerPermissions: ['read_news'], action: 'block', targetId: 'u3' })).toBe('forbidden');
    expect(authorizeAdminUsers({ callerId: 'u2', callerPermissions: ['read_news'], action: 'unblock', targetId: 'u3' })).toBe('forbidden');
    expect(authorizeAdminUsers({ ...editor, action: 'block', targetId: 'u2' })).toBeNull();
    expect(authorizeAdminUsers({ ...editor, action: 'unblock', targetId: 'u2' })).toBeNull();
    expect(authorizeAdminUsers({ ...editor, action: 'block', targetId: 'u1' })).toBe('self_block');
    expect(authorizeAdminUsers({ ...editor, action: 'unblock', targetId: 'u1' })).toBe('self_block');
    expect(authorizeAdminUsers({ ...editor, action: 'block', targetId: 'a2', targetIsAdmin: true })).toBe('admin_only');
    expect(authorizeAdminUsers({ ...editor, action: 'unblock', targetId: 'a2', targetIsAdmin: true })).toBe('admin_only');
    expect(authorizeAdminUsers({ ...admin, action: 'block', targetId: 'a2', targetIsAdmin: true })).toBeNull();
  });
});
