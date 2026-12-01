-- Examiner profiles are derived from Supabase Auth users. Users are managed exclusively in Supabase
-- (Dashboard → Authentication → Users); every auth user automatically gets exactly one profile row.

-- Remove the prototype examiners that were seeded from data/examiners.json (never linked to an auth user).
delete from public.examiners where user_id is null;

drop trigger if exists on_auth_user_link_examiner on auth.users;
drop function if exists public.link_examiner_to_auth_user();

create or replace function public.unique_examiner_shortcode(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_counter integer := 1;
begin
  v_base := upper(left(regexp_replace(coalesce(p_name, ''), '[^[:alpha:]]', '', 'g'), 2));
  v_base := rpad(v_base, 2, 'X');
  v_candidate := v_base;
  while exists (select 1 from public.examiners as e where lower(e.shortcode) = lower(v_candidate)) loop
    v_counter := v_counter + 1;
    v_candidate := v_base || v_counter::text;
  end loop;
  return v_candidate;
end;
$$;

create or replace function public.create_examiner_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.email is null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    update public.examiners
    set email = new.email,
        modification_date = now()
    where user_id = new.id
      and email is distinct from new.email;
    if found or exists (select 1 from public.examiners as e where e.user_id = new.id) then
      return new;
    end if;
  end if;

  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );

  insert into public.examiners (id, user_id, name, email, shortcode, country, details, is_admin, modification_date)
  values (
    new.id,
    new.id,
    v_name,
    new.email,
    public.unique_examiner_shortcode(v_name),
    coalesce(nullif(upper(trim(new.raw_user_meta_data ->> 'country')), ''), 'DE'),
    '',
    false,
    now()
  )
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_create_examiner
after insert or update of email on auth.users
for each row execute function public.create_examiner_for_auth_user();

revoke all on function public.unique_examiner_shortcode(text) from public, anon, authenticated;
revoke all on function public.create_examiner_for_auth_user() from public, anon, authenticated;

-- Backfill profiles for auth users that already exist.
do $$
declare
  v_user record;
  v_name text;
begin
  for v_user in
    select u.id, u.email, u.raw_user_meta_data
    from auth.users as u
    where u.email is not null
      and not exists (select 1 from public.examiners as e where e.user_id = u.id)
    order by u.created_at
  loop
    v_name := coalesce(
      nullif(trim(v_user.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(v_user.raw_user_meta_data ->> 'full_name'), ''),
      split_part(v_user.email, '@', 1)
    );
    insert into public.examiners (id, user_id, name, email, shortcode, country, details, is_admin, modification_date)
    values (
      v_user.id, v_user.id, v_name, v_user.email, public.unique_examiner_shortcode(v_name),
      coalesce(nullif(upper(trim(v_user.raw_user_meta_data ->> 'country')), ''), 'DE'), '', false, now()
    )
    on conflict do nothing;
  end loop;
end;
$$;
