-- 046: stage levels and O Level readiness (owner's decision of 25 Dec 2026).
-- Each learner has a stage per subject (the Mastery Framework's Stages 1-5,
-- and Stage 6 for "ready for the O Level course"). Zivora reads the learner's
-- assessments and suggests a starting stage ('suggested', with its reason);
-- the learner's teacher or an owner or academic admin approves it or places
-- the learner elsewhere with a reason ('placed'), and later confirms each
-- move up ('moved_up'), which the server allows only once at least 80% of
-- the stage's goals are at Secure mastery or better (server/levels-core.js).
-- A suggestion never sets the stage by itself.
-- Records are kept as history: never changed or deleted (a later record
-- replaces an earlier one). Only the server writes them, after checking who
-- asks. The learner's guardians and teacher, and admins, read them. The child
-- reads none here: the server shows the child their stage, a progress bar
-- and the stage's goals as done or still growing, never the mastery labels.
-- A Quran-only teacher (045) reads none.
-- Nothing existing changes.

create table public.learner_stages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  stage smallint not null check (stage between 1 and 6),
  from_stage smallint check (from_stage between 1 and 6),
  kind text not null check (kind in ('suggested', 'placed', 'moved_up')),
  suggestion_id uuid references public.learner_stages(id) on delete set null,
  reason text check (length(reason) <= 500),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_by_name text check (length(decided_by_name) <= 120),
  created_at timestamptz not null default now(),
  -- A suggestion or a starting stage needs a reason; neither is ever Stage 6.
  check (kind not in ('suggested', 'placed') or (stage <= 5 and length(trim(coalesce(reason, ''))) > 0)),
  check (suggestion_id is null or kind = 'placed'),
  -- Moving up is one stage at a time.
  check (kind <> 'moved_up' or (from_stage is not null and stage = from_stage + 1))
);
create index learner_stages_subject_idx on public.learner_stages(student_id, subject, created_at desc);

alter table public.learner_stages enable row level security;
revoke all on public.learner_stages from public, anon, authenticated;
grant select on public.learner_stages to authenticated;
grant select, insert on public.learner_stages to service_role;
create policy "learner stage read" on public.learner_stages for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_guardian_of(student_id));
-- Kept as written: nobody changes a record (deleting a family still removes them).
create or replace function public.zivora_learner_stage_fixed()
returns trigger language plpgsql as $$
begin raise exception 'A stage record cannot be changed; record a new one.'; end $$;
create trigger zivora_learner_stage_fixed before update on public.learner_stages
  for each row execute function public.zivora_learner_stage_fixed();
create trigger zivora_audit after insert or update or delete on public.learner_stages
  for each row execute function public.zivora_audit();

-- The family export now also lists the stage records. It keeps every table
-- 045 listed; a table that does not exist yet is skipped.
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
    'teacher_assistant_requests', 'learner_avatars', 'quran_notes', 'quran_memorised', 'quran_teachers', 'learner_stages']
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
