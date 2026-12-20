-- Zivora Academy: learner logins. A parent creates a simple username and
-- password for each child. The child signs in with those and sees only their
-- own reflections and skills (the Row Level Security from 002 and 004 already
-- limits a signed-in learner to their own rows). Assessments are hidden from
-- learners altogether (section 3).
-- Apply after 001-004. Nothing is deleted.
--
-- The sign-in account itself is created by the Zivora server with the
-- Supabase service_role key (only the server holds it). This file adds the
-- table that records each child's username, and the one function the server
-- calls to link a new sign-in account to the right child.

begin;

-- 1. One login per learner. The username is what the child types; the
--    sign-in email behind it is <username>@learners.zivora.invalid, which can
--    never receive mail, so nobody can reset it except the parent.
create table public.learner_logins (
  student_id uuid primary key references public.students(id) on delete cascade,
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z][a-z0-9.-]{2,29}$'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.learner_logins enable row level security;

-- Guardians see the usernames of their own children (to show and reset them),
-- and a learner sees their own. Nobody writes through the app: the server
-- does, through zivora_link_learner_login below.
create policy "learner login read" on public.learner_logins for select
  using (public.zivora_is_guardian_of(student_id) or profile_id = auth.uid());
revoke insert, update, delete on public.learner_logins from anon, authenticated;

-- 2. Link a newly created sign-in account to a child, in one step: a student
--    profile, student membership of the family (not guardian), the child's
--    students.profile_id, and the username. Server only.
create or replace function public.zivora_link_learner_login(
  target_student uuid, login_user uuid, login_username text, parent uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  s public.students;
  org uuid;
begin
  select * into s from public.students where id = target_student for update;
  if not found then raise exception 'No such learner'; end if;
  if s.profile_id is not null then raise exception 'This learner already has a login'; end if;
  if not exists (select 1 from public.family_members
                 where family_id = s.family_id and profile_id = parent and member_role = 'guardian') then
    raise exception 'Only a parent in this family can create the login';
  end if;
  select organisation_id into org from public.family_groups where id = s.family_id;

  insert into public.profiles(id, display_name, role, organisation_id)
    values (login_user, s.display_name, 'student', org);
  insert into public.family_members(family_id, profile_id, relationship, member_role)
    values (s.family_id, login_user, 'child', 'student');
  update public.students set profile_id = login_user where id = s.id;
  insert into public.learner_logins(student_id, profile_id, username, created_by)
    values (s.id, login_user, login_username, parent);
end;
$$;
revoke execute on function public.zivora_link_learner_login(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.zivora_link_learner_login(uuid, uuid, text, uuid) to service_role;

-- 3. Assessments are for parents, teachers and (later) the AI assessment
--    agent, not for children: a learner signed in as themselves no longer
--    reads any assessment record, their own included (002 allowed it).
drop policy if exists "student self assessment read" on public.assessment_records;

commit;
