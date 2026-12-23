-- 030: teacher workload. A teacher's week in one place: class sessions (from
-- the timetable), check-ins they asked for, parent meetings, leave, and
-- teaching hours, which are worked out from these records on the page.
-- 1. teacher_meetings: a meeting the learner's teacher (or an admin) sets up
--    with a learner's family: when, how long, what about, notes, and the
--    outcome once held. The teacher it belongs to comes from the database.
--    The learner's guardians read their own child's meetings, notes and
--    outcome included. Children read none.
-- 2. teacher_leave: a teacher asks for leave (dates and an optional reason;
--    no medical detail is needed). An owner or academic admin approves or
--    declines it with a note. The teacher can cancel a request, or approved
--    leave that has not started. Only the teacher and admins read it.

create table public.teacher_meetings (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  teacher_profile_id uuid references public.profiles(id) on delete set null,
  teacher_name text check (length(teacher_name) <= 120),
  starts_at timestamptz not null,
  minutes int not null default 30 check (minutes between 5 and 240),
  title text not null check (length(trim(title)) between 1 and 160),
  notes text check (length(notes) <= 2000),
  status text not null default 'scheduled' check (status in ('scheduled', 'done', 'cancelled')),
  outcome text check (length(outcome) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'done' or length(trim(coalesce(outcome, ''))) > 0)
);
create index teacher_meetings_teacher_idx on public.teacher_meetings(teacher_profile_id, starts_at);
create index teacher_meetings_student_idx on public.teacher_meetings(student_id, starts_at desc);

create table public.teacher_leave (
  id uuid primary key default gen_random_uuid(),
  teacher_profile_id uuid references public.profiles(id) on delete cascade,
  teacher_name text check (length(teacher_name) <= 120),
  starts_on date not null,
  ends_on date not null,
  reason text check (length(reason) <= 500),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined', 'cancelled')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_by_name text check (length(decided_by_name) <= 120),
  decided_at timestamptz,
  decision_note text check (length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366)
);
create index teacher_leave_teacher_idx on public.teacher_leave(teacher_profile_id, starts_on);

create or replace function public.zivora_meeting_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.teacher_profile_id := auth.uid();
    new.teacher_name := (select p.display_name from public.profiles p where p.id = auth.uid());
    new.status := 'scheduled'; new.outcome := null; new.created_at := now(); new.updated_at := now();
    if new.starts_at < now() - interval '30 days' then raise exception 'A new meeting cannot be more than 30 days in the past.'; end if;
  else
    if new.student_id is distinct from old.student_id or new.teacher_profile_id is distinct from old.teacher_profile_id
       or new.teacher_name is distinct from old.teacher_name or new.created_at is distinct from old.created_at then
      raise exception 'The learner and teacher of a meeting stay as first written.';
    end if;
    if old.status <> 'scheduled' then raise exception 'A meeting that was held or cancelled cannot be changed.'; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.zivora_meeting_stamp() from public, anon, authenticated;
create trigger zivora_meeting_stamp before insert or update on public.teacher_meetings
  for each row execute function public.zivora_meeting_stamp();

create or replace function public.zivora_leave_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if tg_op = 'INSERT' then
    new.teacher_profile_id := auth.uid();
    new.teacher_name := (select p.display_name from public.profiles p where p.id = auth.uid());
    new.status := 'requested'; new.decided_by := null; new.decided_by_name := null; new.decided_at := null; new.decision_note := null;
    new.created_at := now();
    if new.starts_on < today - 30 then raise exception 'Leave cannot start more than 30 days ago.'; end if;
    return new;
  end if;
  if new.teacher_profile_id is distinct from old.teacher_profile_id or new.teacher_name is distinct from old.teacher_name
     or new.starts_on is distinct from old.starts_on or new.ends_on is distinct from old.ends_on
     or new.reason is distinct from old.reason or new.created_at is distinct from old.created_at then
    raise exception 'A leave request''s dates and reason stay as first written.';
  end if;
  if new.status = old.status then raise exception 'Nothing to change.'; end if;
  if new.status = 'cancelled' then
    if old.teacher_profile_id is distinct from auth.uid() then raise exception 'Only the teacher cancels their own leave.'; end if;
    if old.status not in ('requested', 'approved') or (old.status = 'approved' and old.starts_on <= today) then
      raise exception 'Only a request, or approved leave that has not started, can be cancelled.';
    end if;
    new.decided_by := old.decided_by; new.decided_by_name := old.decided_by_name; new.decided_at := old.decided_at; new.decision_note := old.decision_note;
  elsif new.status in ('approved', 'declined') then
    if not public.zivora_is_admin() then raise exception 'Only an owner or academic admin decides on leave.'; end if;
    if old.status <> 'requested' then raise exception 'Only a request waiting for a decision can be approved or declined.'; end if;
    if old.teacher_profile_id = auth.uid() then raise exception 'Someone else decides on your own leave.'; end if;
    new.decided_by := auth.uid();
    new.decided_by_name := (select p.display_name from public.profiles p where p.id = auth.uid());
    new.decided_at := now();
  else
    raise exception 'That change is not allowed.';
  end if;
  return new;
end $$;
revoke execute on function public.zivora_leave_stamp() from public, anon, authenticated;
create trigger zivora_leave_stamp before insert or update on public.teacher_leave
  for each row execute function public.zivora_leave_stamp();

alter table public.teacher_meetings enable row level security;
alter table public.teacher_leave enable row level security;
revoke all on public.teacher_meetings, public.teacher_leave from public, anon, authenticated;
grant select on public.teacher_meetings, public.teacher_leave to authenticated;
grant insert (id, student_id, starts_at, minutes, title, notes) on public.teacher_meetings to authenticated;
grant update (starts_at, minutes, title, notes, status, outcome) on public.teacher_meetings to authenticated;
grant insert (id, starts_on, ends_on, reason) on public.teacher_leave to authenticated;
grant update (status, decision_note) on public.teacher_leave to authenticated;
grant select on public.teacher_meetings, public.teacher_leave to service_role;

create policy "meeting read" on public.teacher_meetings for select to authenticated
  using (public.zivora_is_admin() or teacher_profile_id = auth.uid() or public.zivora_is_teacher_of(student_id)
         or public.zivora_is_guardian_of(student_id));
create policy "meeting add" on public.teacher_meetings for insert to authenticated
  with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id));
create policy "meeting change" on public.teacher_meetings for update to authenticated
  using (public.zivora_is_admin() or (teacher_profile_id = auth.uid() and public.zivora_is_teacher_of(student_id)))
  with check (public.zivora_is_admin() or (teacher_profile_id = auth.uid() and public.zivora_is_teacher_of(student_id)));
create policy "leave read" on public.teacher_leave for select to authenticated
  using (teacher_profile_id = auth.uid() or public.zivora_is_admin());
create policy "leave ask" on public.teacher_leave for insert to authenticated
  with check (public.zivora_is_any_teacher());
create policy "leave change" on public.teacher_leave for update to authenticated
  using (teacher_profile_id = auth.uid() or public.zivora_is_admin())
  with check (teacher_profile_id = auth.uid() or public.zivora_is_admin());

do $$
declare t text;
begin
  foreach t in array array['teacher_meetings', 'teacher_leave'] loop
    execute format('create trigger zivora_audit after insert or update or delete on public.%I
                    for each row execute function public.zivora_audit()', t);
  end loop;
end $$;

-- The family export now includes meetings with the teacher.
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
    'support_plans', 'support_plan_steps', 'journal_entries', 'resource_shares', 'teacher_meetings']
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
