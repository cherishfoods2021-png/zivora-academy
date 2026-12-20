-- Zivora Academy: security fixes for 001_initial_schema.sql
-- Apply after 001, in the Supabase SQL Editor. Safe to run on a database that
-- already has data: it changes permissions and adds one column, nothing is deleted.

begin;

-- FIX 1 (critical): a signed-in user could change their own profile's role to
-- 'admin' (or move to another organisation), because "profile self update"
-- allowed updating every column of their own row.
-- From now on, signed-in users can only change their display name. Roles,
-- organisations and new profiles are set by the trusted server (service role).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;
drop policy if exists "admin profile all" on public.profiles;

-- FIX 2: family membership did not separate parents from children. A child
-- added to their family got full parent rights (edit assessments, delete
-- siblings). Add a member role; only guardians get family-wide rights.
alter table public.family_members
  add column if not exists member_role text not null default 'guardian'
  check (member_role in ('guardian','student'));

update public.family_members fm set member_role = 'student'
from public.profiles p
where p.id = fm.profile_id and p.role = 'student';

-- Family-wide access now means: you are a GUARDIAN in that family.
create or replace function public.zivora_is_family_member(target_family uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.family_members fm
    where fm.family_id = target_family and fm.profile_id = auth.uid()
      and fm.member_role = 'guardian'
  );
$$;

-- A student signed in as themselves can read their own records, and nothing else.
create or replace function public.zivora_is_student_self(target_student uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.students s
    where s.id = target_student and s.profile_id = auth.uid()
  );
$$;

create policy "student self read" on public.students for select
  using (profile_id = auth.uid());
create policy "student self assessment read" on public.assessment_records for select
  using (public.zivora_is_student_self(student_id));
create policy "student self session read" on public.learning_sessions for select
  using (public.zivora_is_student_self(student_id));
create policy "student self pathway read" on public.learning_pathways for select
  using (public.zivora_is_student_self(student_id));

-- FIX 3: assessed_by could be set to any person, so a record could claim a
-- teacher wrote it. Always record the signed-in user who saved it.
create or replace function public.zivora_set_assessed_by()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.assessed_by := auth.uid();
  end if;
  return new;
end;
$$;
drop trigger if exists zivora_assessed_by on public.assessment_records;
create trigger zivora_assessed_by before insert on public.assessment_records
  for each row execute function public.zivora_set_assessed_by();

-- FIX 4: the helper functions are only for policies; don't expose them to
-- signed-out visitors.
revoke execute on function public.zivora_is_admin() from anon;
revoke execute on function public.zivora_is_teacher_of(uuid) from anon;
revoke execute on function public.zivora_is_family_member(uuid) from anon;
revoke execute on function public.zivora_is_student_self(uuid) from anon;

commit;

-- Still open (decisions, not bugs; see README):
-- * zivora_is_admin() is academy-wide across ALL organisations.
-- * Guardians can edit any assessment of their child, including teachers' ones.
-- * Guardians can delete a student, which also deletes all their records.
