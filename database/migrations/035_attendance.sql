-- 035: attendance (owner: "do these all", 23 Dec 2026). Nothing existing changes.
--
-- attendance_records: the learner's assigned teacher (or an admin) marks a
-- learner present, late, absent or excused for a day, either for the whole
-- day or for one subject's session, with an optional short note. One mark
-- per learner, day and subject; a later change updates it, and every change
-- is kept in the change log. Read by the learner's guardians, their teacher
-- and admins. Children don't see it. Who marked it comes from the database.
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  on_date date not null,
  subject text not null default 'Day' check (length(trim(subject)) between 1 and 60),
  status text not null check (status in ('present', 'late', 'absent', 'excused')),
  note text check (length(note) <= 300),
  marked_by uuid references public.profiles(id) on delete set null,
  marked_by_name text check (length(marked_by_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, on_date, subject)
);
create index attendance_records_student_idx on public.attendance_records(student_id, on_date desc);

create or replace function public.zivora_attendance_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.on_date > (now() at time zone 'Asia/Karachi')::date then raise exception 'Attendance cannot be marked for a future day.'; end if;
  if new.on_date < (now() at time zone 'Asia/Karachi')::date - 60 then raise exception 'Attendance can be marked for the last 60 days only.'; end if;
  if tg_op = 'UPDATE' and (new.student_id is distinct from old.student_id or new.on_date is distinct from old.on_date
                           or new.subject is distinct from old.subject or new.created_at is distinct from old.created_at) then
    raise exception 'Change the mark, not the learner, day or subject.';
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  new.marked_by := auth.uid();
  new.marked_by_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.zivora_attendance_stamp() from public, anon, authenticated;
create trigger zivora_attendance_stamp before insert or update on public.attendance_records
  for each row execute function public.zivora_attendance_stamp();

alter table public.attendance_records enable row level security;
revoke all on public.attendance_records from public, anon, authenticated;
grant select, insert on public.attendance_records to authenticated;
grant update (status, note) on public.attendance_records to authenticated;
grant select on public.attendance_records to service_role;

create policy "attendance read" on public.attendance_records for select to authenticated
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "attendance add" on public.attendance_records for insert to authenticated
  with check (public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "attendance change" on public.attendance_records for update to authenticated
  using (public.zivora_is_teacher_of(student_id) or public.zivora_is_admin())
  with check (public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());

create trigger zivora_audit after insert or update or delete on public.attendance_records
  for each row execute function public.zivora_audit();

-- The family export now includes attendance (and keeps everything before it,
-- and the teacher assistant's requests that 038 adds;
-- tables not created yet are skipped).
create or replace function public.zivora_export_family(target_family uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  sids uuid[];
  out jsonb;
  t text;
  rows jsonb;
begin
  if not exists (select 1 from family_groups where id = target_family) then
    raise exception 'No family with id %', target_family;
  end if;
  select coalesce(array_agg(id), '{}') into sids from students where family_id = target_family;
  out := jsonb_build_object(
    'exported_at', now(),
    'family', (select to_jsonb(f) from family_groups f where f.id = target_family),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                  'profile_id', fm.profile_id, 'member_role', fm.member_role, 'relationship', fm.relationship,
                  'display_name', p.display_name, 'email', u.email)), '[]')
                from family_members fm join profiles p on p.id = fm.profile_id
                left join auth.users u on u.id = fm.profile_id
                where fm.family_id = target_family),
    'students', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from students s where s.family_id = target_family),
    'consents', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from consents c where c.family_id = target_family),
    'dashboard_records', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from family_app_state a where a.family_id = target_family),
    'fees', (select coalesce(jsonb_agg(to_jsonb(fi)), '[]') from fee_invoices fi where fi.family_id = target_family),
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]') from audit_log l
                  where l.family_id = target_family or l.student_id = any(sids)));
  foreach t in array array[
    'assessment_records', 'learning_sessions', 'learning_pathways', 'mastery_records', 'learner_reflections',
    'learner_logins', 'ai_assessments', 'tutor_sessions', 'skill_progress', 'pathway_versions',
    'lesson_plans', 'progress_reports', 'teacher_assignments', 'observations', 'family_messages', 'checkin_requests', 'mastery_decisions',
    'support_plans', 'support_plan_steps', 'journal_entries', 'resource_shares', 'teacher_meetings',
    'learner_projects', 'project_comments', 'learner_notes', 'attendance_records', 'teacher_assistant_requests']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where x.student_id = any($1)', t)
        into rows using sids;
      out := out || jsonb_build_object(t, rows);
    end if;
  end loop;
  return out;
end $$;
revoke execute on function public.zivora_export_family(uuid) from public, anon, authenticated, service_role;
