import { describe, expect, it } from 'vitest';
import { createPermissions } from './permissions';

describe('createPermissions', () => {
  it('grants every permission to admins', () => {
    const { can, isAdmin } = createPermissions(['is_admin']);
    expect(isAdmin).toBe(true);
    expect(can('edit_users')).toBe(true);
    expect(can('write_events')).toBe(true);
  });

  it('only grants listed effective permissions to other users', () => {
    const { can, isAdmin } = createPermissions(['read_techniques', 'participate_exams']);
    expect(isAdmin).toBe(false);
    expect(can('read_techniques')).toBe(true);
    expect(can('write_techniques')).toBe(false);
    expect(can('create_exams')).toBe(false);
    expect(can('edit_users')).toBe(false);
  });
});
