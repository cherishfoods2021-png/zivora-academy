-- 017: people management for the academy admin (owner decision 22 Dec 2026).
-- Adds two things; nothing is deleted and no existing row changes meaning.
--
-- 1. A learner's enrolment status, so the admin can archive a learner who
--    leaves without deleting any of their records. Every learner starts
--    'active'. Archived = 'withdrawn' (the enum from 001). Only an admin (or
--    the trusted server) changes it; a teacher can still set birth dates and
--    optional subjects (013), but not this.
-- 2. The admin can link a teacher to a learner and remove the link. Until now
--    teacher_assignments could only be read; links were made in the SQL Editor.

alter table public.students
  add column if not exists enrolment_status public.zivora_enrolment_status not null default 'active',
  add column if not exists status_changed_at timestamptz;

-- Runs as the caller (not security definer), so current_user is the real
-- database role: 'authenticated' or 'anon' for anyone using the app.
create or replace function public.zivora_guard_enrolment_status()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.enrolment_status is distinct from old.enrolment_status then
    if current_user in ('authenticated', 'anon') and not public.zivora_is_admin() then
      raise exception 'Only an admin can change a learner''s enrolment status';
    end if;
    new.status_changed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists zivora_guard_enrolment_status on public.students;
create trigger zivora_guard_enrolment_status before update on public.students
  for each row execute function public.zivora_guard_enrolment_status();

-- Teacher links: the admin adds and removes them. The teacher is a teacher
-- or admin account, or a parent who teaches (the owner teaches his own
-- children); never a child's own login.
drop policy if exists "teacher assignment admin insert" on public.teacher_assignments;
create policy "teacher assignment admin insert" on public.teacher_assignments for insert
  with check (
    public.zivora_is_admin()
    and exists (select 1 from public.profiles p where p.id = teacher_profile_id and p.role in ('teacher', 'admin', 'parent'))
    and not exists (select 1 from public.students s where s.profile_id = teacher_profile_id)
  );

drop policy if exists "teacher assignment admin delete" on public.teacher_assignments;
create policy "teacher assignment admin delete" on public.teacher_assignments for delete
  using (public.zivora_is_admin());
