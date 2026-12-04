import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExamData, ExamEvent, Profile, Role, Tag, Technique } from '../types';
import type { OpExecutor, PendingOp } from '../sync/syncQueue';
import { eventToPayload, rowsToEvents, type EventRows, type SaveEvaluationPayload } from './eventMappers';
import {
  directPermissions,
  effectivePermissions,
  normalizeDate,
  profileFromRow,
  roleIdsOf,
  tagFromRows,
  tagToRows,
  techniqueFromRows,
  techniqueToRows,
  type PermissionRows,
  type ProfileRow,
  type TagRow,
  type TagTranslationRow,
  type TechniqueRow,
  type TechniqueTranslationRow,
} from './mappers';

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T;
}

async function loadPermissionRows(client: SupabaseClient): Promise<PermissionRows> {
  const [userPermissions, userRoles, rolePermissions] = await Promise.all([
    client.from('user_permissions').select('user_id, permission'),
    client.from('user_roles').select('user_id, role_id'),
    client.from('role_permissions').select('role_id, permission'),
  ]);
  return {
    userPermissions: unwrap<PermissionRows['userPermissions']>(userPermissions),
    userRoles: unwrap<PermissionRows['userRoles']>(userRoles),
    rolePermissions: unwrap<PermissionRows['rolePermissions']>(rolePermissions),
  };
}

export async function loadProfiles(client: SupabaseClient): Promise<{ profiles: Profile[]; rows: PermissionRows }> {
  const [profiles, rows] = await Promise.all([client.from('profiles').select('*'), loadPermissionRows(client)]);
  return {
    profiles: unwrap<ProfileRow[]>(profiles).map((row) => profileFromRow(row, effectivePermissions(row.id, rows))),
    rows,
  };
}

/** Loads the signed-in user's profile with effective permissions; null if no profile exists. */
export async function loadOwnProfile(client: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data, error } = await client.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const permissions = unwrap<string[]>(await client.rpc('effective_permissions', { p_user_id: userId }));
  return profileFromRow(data as ProfileRow, permissions);
}

export async function loadMasterData(client: SupabaseClient): Promise<ExamData> {
  const [techniques, techniqueTranslations, techniqueTags, tags, tagTranslations, profiles] = await Promise.all([
    client.from('techniques').select('*'),
    client.from('technique_translations').select('*'),
    client.from('technique_tags').select('*'),
    client.from('tags').select('*'),
    client.from('tag_translations').select('*'),
    loadProfiles(client),
  ]);

  const translationRows = unwrap<TechniqueTranslationRow[]>(techniqueTranslations);
  const tagLinks = unwrap<Array<{ technique_id: string; tag_id: string }>>(techniqueTags);
  const tagTranslationRows = unwrap<TagTranslationRow[]>(tagTranslations);

  return {
    techniques: unwrap<TechniqueRow[]>(techniques).map((row) => techniqueFromRows(
      row,
      translationRows.filter((translation) => translation.technique_id === row.id),
      tagLinks.filter((link) => link.technique_id === row.id).map((link) => link.tag_id),
    )),
    tags: unwrap<TagRow[]>(tags).map((row) => tagFromRows(row, tagTranslationRows.filter((translation) => translation.tag_id === row.id))),
    examiners: profiles.profiles,
    generalTasks: [],
  };
}

export async function saveTechnique(client: SupabaseClient, item: Technique): Promise<void> {
  const rows = techniqueToRows(item);
  unwrap(await client.from('techniques').upsert(rows.technique));
  unwrap(await client.from('technique_translations').delete().eq('technique_id', item.id));
  if (rows.translations.length) unwrap(await client.from('technique_translations').insert(rows.translations));
  unwrap(await client.from('technique_tags').delete().eq('technique_id', item.id));
  if (rows.tagIds.length) {
    unwrap(await client.from('technique_tags').insert(rows.tagIds.map((tagId) => ({ technique_id: item.id, tag_id: tagId }))));
  }
}

export async function saveTag(client: SupabaseClient, tag: Tag): Promise<void> {
  const rows = tagToRows(tag);
  unwrap(await client.from('tags').upsert(rows.tag));
  unwrap(await client.from('tag_translations').delete().eq('tag_id', tag.id));
  if (rows.translations.length) unwrap(await client.from('tag_translations').insert(rows.translations));
}

export async function deleteTechnique(client: SupabaseClient, id: string): Promise<void> {
  unwrap(await client.from('techniques').delete().eq('id', id));
}

export async function deleteTag(client: SupabaseClient, id: string): Promise<void> {
  unwrap(await client.from('tags').delete().eq('id', id));
}


export async function saveProfile(client: SupabaseClient, profile: Profile): Promise<void> {
  unwrap(await client.from('profiles').update({
    name: profile.name,
    shortcode: profile.shortcode,
    country: profile.country,
    details: profile.details,
    modification_date: normalizeDate(profile.modification_date),
  }).eq('id', profile.id));
}

export interface UserAdminData {
  profiles: Profile[];
  roles: Role[];
  /** Direct permissions per user id. */
  direct: Record<string, string[]>;
  /** Role ids per user id. */
  roleIds: Record<string, string[]>;
}

export async function loadUserAdminData(client: SupabaseClient): Promise<UserAdminData> {
  const [{ profiles, rows }, rolesResult] = await Promise.all([loadProfiles(client), client.from('roles').select('*').order('name')]);
  const roles = unwrap<Array<{ id: string; name: string; description: string | null; is_default: boolean; modification_date: string }>>(rolesResult)
    .map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? '',
      is_default: row.is_default,
      permissions: rows.rolePermissions.filter((item) => item.role_id === row.id).map((item) => item.permission),
      modification_date: normalizeDate(row.modification_date),
    }));
  return {
    profiles,
    roles,
    direct: Object.fromEntries(profiles.map((profile) => [profile.id, directPermissions(profile.id, rows)])),
    roleIds: Object.fromEntries(profiles.map((profile) => [profile.id, roleIdsOf(profile.id, rows)])),
  };
}

function diff(before: string[], after: string[]) {
  return { added: after.filter((item) => !before.includes(item)), removed: before.filter((item) => !after.includes(item)) };
}

export async function saveUserAccess(client: SupabaseClient, userId: string, before: { direct: string[]; roleIds: string[] }, after: { direct: string[]; roleIds: string[] }): Promise<void> {
  const permissions = diff(before.direct, after.direct);
  const roles = diff(before.roleIds, after.roleIds);
  if (permissions.added.length) unwrap(await client.from('user_permissions').insert(permissions.added.map((permission) => ({ user_id: userId, permission }))));
  if (roles.added.length) unwrap(await client.from('user_roles').insert(roles.added.map((roleId) => ({ user_id: userId, role_id: roleId }))));
  if (permissions.removed.length) unwrap(await client.from('user_permissions').delete().eq('user_id', userId).in('permission', permissions.removed));
  if (roles.removed.length) unwrap(await client.from('user_roles').delete().eq('user_id', userId).in('role_id', roles.removed));
}

export async function saveRole(client: SupabaseClient, role: Role, previousPermissions: string[]): Promise<void> {
  unwrap(await client.from('roles').upsert({
    id: role.id, name: role.name, description: role.description, is_default: role.is_default, modification_date: normalizeDate(role.modification_date),
  }));
  const permissions = diff(previousPermissions, role.permissions.filter((code) => code !== 'is_admin'));
  if (permissions.added.length) unwrap(await client.from('role_permissions').insert(permissions.added.map((permission) => ({ role_id: role.id, permission }))));
  if (permissions.removed.length) unwrap(await client.from('role_permissions').delete().eq('role_id', role.id).in('permission', permissions.removed));
}

export async function deleteRole(client: SupabaseClient, roleId: string): Promise<void> {
  unwrap(await client.from('roles').delete().eq('id', roleId));
}

export type AdminUsersRequest =
  | { action: 'create'; email: string; name: string }
  | { action: 'invite'; userId: string }
  | { action: 'setPassword'; userId: string; password: string }
  | { action: 'setEmail'; userId: string; email: string }
  | { action: 'block' | 'unblock'; userId: string }
  | { action: 'delete'; userId: string };

export class AdminUsersError extends Error {
  constructor(readonly code: string, message?: string) {
    super(message || code);
  }
}

/** Calls the Edge Function `admin-users` (secret-key operations on Supabase Auth). */
export async function callAdminUsers(client: SupabaseClient, request: AdminUsersRequest): Promise<{ userId?: string }> {
  const { data, error } = await client.functions.invoke('admin-users', { body: request });
  if (error) {
    let code = 'server';
    let message = error.message;
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const body = await context.json() as { error?: string; message?: string };
        code = body.error ?? code;
        message = body.message ?? message;
      } catch {
        // Keep the generic error.
      }
    }
    if (/unknown action/i.test(message)) code = 'outdated';
    throw new AdminUsersError(code, message);
  }
  return (data ?? {}) as { userId?: string };
}


export async function pullEvents(client: SupabaseClient): Promise<ExamEvent[]> {
  const tables = ['exam_events', 'exam_event_examiners', 'exams', 'exam_techniques', 'candidates', 'candidate_levels', 'candidate_examiners', 'evaluations', 'task_evaluations'] as const;
  const results = await Promise.all(tables.map((table) => client.from(table).select('*')));
  const [events, eventExaminers, exams, examTechniques, candidates, candidateLevels, candidateExaminers, evaluations, taskEvaluations] = results.map((result) => unwrap<unknown[]>(result));
  return rowsToEvents({
    events, eventExaminers, exams, examTechniques, candidates, candidateLevels, candidateExaminers, evaluations, taskEvaluations,
  } as EventRows);
}

export function createExecutor(client: SupabaseClient): OpExecutor {
  return async (op: PendingOp) => {
    switch (op.kind) {
      case 'saveEvent':
        unwrap(await client.rpc('save_exam_event', { payload: eventToPayload(op.event) }));
        return;
      case 'deleteEvent':
        unwrap(await client.from('exam_events').delete().eq('id', op.id));
        return;
      case 'deleteTechnique':
        await deleteTechnique(client, op.id);
        return;
      case 'deleteTag':
        await deleteTag(client, op.id);
        return;
      case 'saveEvaluation': {
        const payload: SaveEvaluationPayload = {
          eventId: op.eventId, examId: op.examId, candidateId: op.candidateId, modification_date: normalizeDate(op.modification_date), evaluation: op.evaluation,
        };
        unwrap(await client.rpc('save_evaluation', { payload }));
        return;
      }
      case 'saveTechnique':
        await saveTechnique(client, op.item);
        return;
      case 'saveTag':
        await saveTag(client, op.tag);
        return;
      case 'saveProfile':
        await saveProfile(client, op.profile);
    }
  };
}
