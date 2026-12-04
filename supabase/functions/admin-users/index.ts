// Supabase Edge Function: user administration that needs the secret key.
// Actions: create, invite, setPassword, setEmail, block, unblock, delete. The caller is verified via the JWT,
// permissions come from public.effective_permissions(); admins can only be changed by admins.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { authorizeAdminUsers, ERROR_STATUS, type AdminUsersAction, type AdminUsersError } from './rules.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function fail(error: AdminUsersError, message?: string) {
  return json({ error, message }, ERROR_STATUS[error]);
}

function secretKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    return parsed.default ?? Object.values(parsed)[0];
  }
  throw new Error('No secret key available');
}

const ACTIONS: AdminUsersAction[] = ['create', 'invite', 'setPassword', 'setEmail', 'block', 'unblock', 'delete'];

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return fail('invalid_input', 'POST required');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return fail('unauthorized');
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return fail('unauthorized');
  const callerId = userData.user.id;

  let body: { action?: AdminUsersAction; userId?: string; email?: string; password?: string; name?: string };
  try {
    body = await request.json();
  } catch {
    return fail('invalid_input', 'JSON body required');
  }
  if (!body.action || !ACTIONS.includes(body.action)) return fail('invalid_input', 'Unknown action');

  const { data: permissions, error: permissionError } = await admin.rpc('effective_permissions', { p_user_id: callerId });
  if (permissionError) return json({ error: 'server', message: permissionError.message }, 500);

  let targetIsAdmin = false;
  let adminCount = 0;
  let targetEmail = body.email?.trim();
  let targetEmailConfirmed = false;
  if (body.userId) {
    const { data: target, error: targetError } = await admin.auth.admin.getUserById(body.userId);
    if (targetError || !target.user) return fail('invalid_input');
    targetEmail ??= target.user.email;
    targetEmailConfirmed = Boolean(target.user.email_confirmed_at);
    const { data, error } = await admin.rpc('is_admin_user', { p_user_id: body.userId });
    if (error) return json({ error: 'server', message: error.message }, 500);
    targetIsAdmin = Boolean(data);
    const { count, error: countError } = await admin
      .from('user_permissions')
      .select('user_id', { count: 'exact', head: true })
      .eq('permission', 'is_admin');
    if (countError) return json({ error: 'server', message: countError.message }, 500);
    adminCount = count ?? 0;
  }

  const denied = authorizeAdminUsers({
    action: body.action,
    callerId,
    callerPermissions: (permissions as string[] | null) ?? [],
    targetId: body.userId,
    targetIsAdmin,
    adminCount,
    email: targetEmail,
    password: body.password,
    name: body.name,
  });
  if (denied) return fail(denied);

  switch (body.action) {
    case 'create': {
      const { data, error } = await admin.auth.admin.createUser({
        email: body.email!.trim(),
        email_confirm: false,
        user_metadata: { name: body.name!.trim() },
      });
      if (error) return json({ error: 'server', message: error.message }, 400);
      return json({ userId: data.user.id });
    }
    case 'invite': {
      const redirectTo = Deno.env.get('APP_SITE_URL') ?? undefined;
      const { data, error } = targetEmailConfirmed
        ? await admin.auth.resetPasswordForEmail(targetEmail!, { redirectTo })
        : await admin.auth.admin.inviteUserByEmail(targetEmail!, { redirectTo });
      if (error) return json({ error: 'server', message: error.message }, 400);
      return json({ userId: body.userId });
    }
    case 'setPassword': {
      const { error } = await admin.auth.admin.updateUserById(body.userId!, { password: body.password });
      if (error) return json({ error: 'server', message: error.message }, 400);
      return json({ ok: true });
    }
    case 'setEmail': {
      const { error } = await admin.auth.admin.updateUserById(body.userId!, { email: body.email!.trim(), email_confirm: true });
      if (error) return json({ error: 'server', message: error.message }, 400);
      return json({ ok: true });
    }
    case 'block':
    case 'unblock': {
      const blocked = body.action === 'block';
      if (blocked) {
        const { data: profile, error: profileError } = await admin.from('profiles').update({ blocked }).eq('id', body.userId!).select('id').maybeSingle();
        if (profileError) return json({ error: 'server', message: profileError.message }, 400);
        if (!profile) return json({ error: 'server', message: 'User profile not found' }, 404);
      }
      const { error: authError } = await admin.auth.admin.updateUserById(body.userId!, { ban_duration: blocked ? '876000h' : 'none' });
      if (authError) return json({ error: 'server', message: authError.message }, 400);
      if (!blocked) {
        const { data: profile, error: profileError } = await admin.from('profiles').update({ blocked }).eq('id', body.userId!).select('id').maybeSingle();
        if (profileError) return json({ error: 'server', message: profileError.message }, 400);
        if (!profile) return json({ error: 'server', message: 'User profile not found' }, 404);
      }
      return json({ ok: true });
    }
    case 'delete': {
      const { error } = await admin.auth.admin.deleteUser(body.userId!);
      if (error) {
        if (/last administrator/i.test(error.message)) return fail('last_admin');
        return json({ error: 'server', message: error.message }, 400);
      }
      return json({ ok: true });
    }
  }
});
