-- Zivora Academy: invite-only family onboarding, and cloud storage for the
-- dashboard's records while they move from the browser to proper tables.
-- Apply after 001 and 002.

begin;

-- 1. Invitations. Only invited email addresses can create a family.
--    Add one in the Supabase SQL Editor:
--      insert into public.zivora_invites(email, family_name) values ('parent@example.com', 'Family name');
create table public.zivora_invites (
  email text primary key check (email = lower(email)),
  family_name text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table public.zivora_invites enable row level security;
-- No policies: nobody can read or change invites through the app. Admins use the SQL Editor.

-- 2. Onboarding. Called once by an invited parent after their first sign-in.
--    Creates their profile, their family, guardian membership and the children.
--    Runs with owner rights (security definer) because 002 stops users creating
--    profiles directly; every check that matters is inside the function.
create or replace function public.zivora_onboard_family(children jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  user_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  inv public.zivora_invites;
  org_id uuid;
  fam_id uuid;
  child jsonb;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if exists (select 1 from public.profiles where id = uid) then
    select fm.family_id into fam_id from public.family_members fm
      where fm.profile_id = uid and fm.member_role = 'guardian' limit 1;
    return fam_id;  -- already onboarded: nothing to do
  end if;
  select * into inv from public.zivora_invites where email = user_email and used_at is null;
  if not found then raise exception 'This email address has not been invited to Zivora'; end if;
  if jsonb_typeof(children) <> 'array' or jsonb_array_length(children) > 10 then
    raise exception 'children must be a list of up to 10 learners';
  end if;

  select id into org_id from public.organisations where slug = 'zivora-academy';
  if org_id is null then
    insert into public.organisations(name, slug) values ('Zivora Academy', 'zivora-academy') returning id into org_id;
  end if;

  insert into public.profiles(id, display_name, role, organisation_id)
    values (uid, inv.family_name || ' parent', 'parent', org_id);
  insert into public.family_groups(organisation_id, name) values (org_id, inv.family_name) returning id into fam_id;
  insert into public.family_members(family_id, profile_id, relationship, member_role)
    values (fam_id, uid, 'parent', 'guardian');

  for child in select * from jsonb_array_elements(children) loop
    if coalesce(trim(child ->> 'name'), '') = '' or length(child ->> 'name') > 60 then
      raise exception 'Each learner needs a name of up to 60 characters';
    end if;
    insert into public.students(family_id, display_name, date_of_birth)
      values (fam_id, trim(child ->> 'name'), nullif(child ->> 'date_of_birth', '')::date);
  end loop;

  update public.zivora_invites set used_at = now() where email = inv.email;
  return fam_id;
end;
$$;
revoke execute on function public.zivora_onboard_family(jsonb) from public, anon;
grant execute on function public.zivora_onboard_family(jsonb) to authenticated;

-- 3. Dashboard records, one row per browser storage key per family.
--    This lets the existing dashboard work across devices now, without
--    rewriting all of its modules at once. Modules then move one at a time
--    into the structured tables (assessment_records, learning_sessions, ...).
--    Guardians only: student logins must not read this, because it holds
--    every sibling's records together.
create table public.family_app_state (
  family_id uuid not null references public.family_groups(id) on delete cascade,
  key text not null check (key ~ '^zivora-[A-Za-z0-9_-]{1,90}$'),
  value text not null check (length(value) <= 2000000),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (family_id, key)
);
alter table public.family_app_state enable row level security;

create policy "guardian app state read" on public.family_app_state for select
  using (public.zivora_is_family_member(family_id));
create policy "guardian app state insert" on public.family_app_state for insert
  with check (public.zivora_is_family_member(family_id));
create policy "guardian app state update" on public.family_app_state for update
  using (public.zivora_is_family_member(family_id))
  with check (public.zivora_is_family_member(family_id));
create policy "guardian app state delete" on public.family_app_state for delete
  using (public.zivora_is_family_member(family_id));

create or replace function public.zivora_stamp_app_state()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
create trigger zivora_app_state_stamp before insert or update on public.family_app_state
  for each row execute function public.zivora_stamp_app_state();

commit;
