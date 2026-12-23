-- 032: notes and small tasks from the teacher to a learner (learner portal
-- part four, owner's "all in order and make them live", 23 Dec 2026).
-- Nothing existing changes.
--
-- learner_notes: the learner's assigned teacher (or an admin) writes a short
-- note (encouragement, feedback, a reminder) or a small task with an optional
-- due date, for one learner. The learner reads it in their space and can tick
-- a task as done. The note's words stay as written; the teacher can only take
-- a note back (withdrawn), and the child can only mark a task done or not
-- done. Read by the learner, their guardians, their teacher and admins.
-- It goes one way: children don't write messages to adults here.
create table public.learner_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'task')),
  body text not null check (length(trim(body)) between 1 and 1000),
  subject text check (length(subject) <= 60),
  due_on date,
  done_at timestamptz,
  withdrawn boolean not null default false,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text check (length(author_name) <= 120),
  created_at timestamptz not null default now(),
  check (kind = 'task' or (due_on is null and done_at is null))
);
create index learner_notes_student_idx on public.learner_notes(student_id, created_at desc);

create or replace function public.zivora_learner_note_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
    new.created_at := now(); new.done_at := null; new.withdrawn := false;
    return new;
  end if;
  if new.student_id is distinct from old.student_id or new.kind is distinct from old.kind or new.body is distinct from old.body
     or new.subject is distinct from old.subject or new.due_on is distinct from old.due_on
     or (new.author_id is distinct from old.author_id and new.author_id is not null) or new.author_name is distinct from old.author_name
     or new.created_at is distinct from old.created_at then
    raise exception 'A note stays as the teacher wrote it.';
  end if;
  -- (author_id may only become empty, when the teacher's account is removed.)
  -- The learner only ticks a task; the teacher or an admin only takes a note back.
  if public.zivora_is_student_self(old.student_id) then
    if new.withdrawn is distinct from old.withdrawn then raise exception 'Only the teacher can take a note back.'; end if;
    if old.kind <> 'task' and new.done_at is not null then raise exception 'Only a task can be ticked.'; end if;
    if new.done_at is not null and old.done_at is null then new.done_at := now(); end if;
    if new.done_at is not null and old.done_at is not null then new.done_at := old.done_at; end if;
  else
    if new.done_at is distinct from old.done_at then raise exception 'Only the learner ticks their task.'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.zivora_learner_note_stamp() from public, anon, authenticated;
create trigger zivora_learner_note_stamp before insert or update on public.learner_notes
  for each row execute function public.zivora_learner_note_stamp();

alter table public.learner_notes enable row level security;
revoke all on public.learner_notes from public, anon, authenticated;
grant select, insert on public.learner_notes to authenticated;
grant update (done_at, withdrawn) on public.learner_notes to authenticated;
grant select on public.learner_notes to service_role;

create policy "learner note read" on public.learner_notes for select to authenticated
  using (public.zivora_is_student_self(student_id) or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "learner note add" on public.learner_notes for insert to authenticated
  with check (public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "learner note change" on public.learner_notes for update to authenticated
  using (public.zivora_is_student_self(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin())
  with check (public.zivora_is_student_self(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());

create trigger zivora_audit after insert or update or delete on public.learner_notes
  for each row execute function public.zivora_audit();

-- The family export now includes the teacher's notes for learners (and keeps
-- everything 029 to 031 added; tables not created yet are skipped).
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
    'learner_projects', 'project_comments', 'learner_notes']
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
