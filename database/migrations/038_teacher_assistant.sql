-- 038: the AI teaching assistant. A teacher asks a question, optionally about
-- one learner they teach, and the server answers from that learner's recorded
-- evidence (server/teacher-assistant.js). Each question and answer is kept with
-- who asked, the model and the tokens used, so the academy can see what the AI
-- said about a child and what it cost.
-- Only the server writes here. The teacher who asked reads their own; owner and
-- academic admins read all (oversight). Guardians and children read none here,
-- but the family export includes the rows about their child.

create table public.teacher_assistant_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_profile_id uuid references public.profiles(id) on delete set null,
  student_id uuid references public.students(id) on delete cascade,
  question text not null check (length(trim(question)) between 3 and 2000),
  answer jsonb not null default '{}'::jsonb check (pg_column_size(answer) <= 20000),
  ai_model text check (length(ai_model) <= 100),
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index teacher_assistant_teacher_idx on public.teacher_assistant_requests(teacher_profile_id, created_at desc);
create index teacher_assistant_student_idx on public.teacher_assistant_requests(student_id, created_at desc);

alter table public.teacher_assistant_requests enable row level security;
revoke all on public.teacher_assistant_requests from public, anon, authenticated;
grant select on public.teacher_assistant_requests to authenticated;
grant select, insert on public.teacher_assistant_requests to service_role;

create policy "assistant read" on public.teacher_assistant_requests for select to authenticated
  using (teacher_profile_id = auth.uid() or public.zivora_is_admin());

create trigger zivora_audit after insert or update or delete on public.teacher_assistant_requests
  for each row execute function public.zivora_audit();

-- The family export now also includes what the teaching assistant said about
-- (the list keeps the learner portal's attendance_records and project_photos from
-- 035 and 036; each table is skipped where it does not exist yet)
-- each child (and keeps every table 032 listed).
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
    'learner_projects', 'project_comments', 'learner_notes', 'attendance_records', 'project_photos',
    'teacher_assistant_requests']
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
