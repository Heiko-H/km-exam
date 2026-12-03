import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { PERMISSION_CODES, type PermissionCode } from '../../supabase/functions/admin-users/rules.ts';

export { PERMISSION_CODES, canAssignPermission, canManageUser, expandPermissions, MIN_PASSWORD_LENGTH } from '../../supabase/functions/admin-users/rules.ts';
export type { PermissionCode } from '../../supabase/functions/admin-users/rules.ts';

export interface Permissions {
  permissions: readonly string[];
  can: (code: PermissionCode) => boolean;
  isAdmin: boolean;
}

export function createPermissions(permissions: readonly string[]): Permissions {
  const set = new Set(permissions);
  return { permissions, can: (code) => set.has('is_admin') || set.has(code), isAdmin: set.has('is_admin') };
}

const PermissionsContext = createContext<Permissions>(createPermissions([]));

export function PermissionsProvider({ permissions, children }: { permissions: readonly string[]; children: ReactNode }) {
  const value = useMemo(() => createPermissions(permissions), [permissions]);
  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): Permissions {
  return useContext(PermissionsContext);
}

export const ALL_PERMISSIONS: readonly PermissionCode[] = PERMISSION_CODES;
