-- 026: teacher portal, part two: the teacher approves the AI's work.
-- 1. Progress reports start as drafts. A parent reads a report only once the
--    learner's teacher (or an admin) approves it; the teacher can also send it
--    back (rejected) with a note. Reports already written stay approved.
-- 2. The learner's teacher can edit a draft report, a draft pathway or a
--    planned lesson before it is used. The AI's own first version is kept
--    beside the edited one (ai_content / ai_plan) with who edited it and when.
-- 3. Check-in requests: the learner's teacher asks a learner for a check-in
--    (or a re-check) in a subject. The child sees only the subject, through
--    the server; the request closes when they start a check-in in it.
-- Only the server (service key) writes these, after checking who asks.
-- Nothing existing is removed.

alter table public.progress_reports
  add column if not exists status text not null default 'approved' check (status in ('draft', 'approved', 'rejected')),
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text check (length(review_note) <= 2000),
  add column if not exists ai_content jsonb,
  add column if not exists edited_by uuid references public.profiles(id) on delete set null,
  add column if not exists edited_at timestamptz;
alter table public.progress_reports alter column status set default 'draft';

drop policy if exists "report read" on public.progress_reports;
create policy "report read" on public.progress_reports for select
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id)
         or (status = 'approved' and public.zivora_is_guardian_of(student_id)));

alter table public.pathway_versions
  add column if not exists ai_content jsonb,
  add column if not exists edited_by uuid references public.profiles(id) on delete set null,
  add column if not exists edited_at timestamptz;
alter table public.lesson_plans
  add column if not exists ai_plan jsonb,
  add column if not exists edited_by uuid references public.profiles(id) on delete set null,
  add column if not exists edited_at timestamptz;

create table public.checkin_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(trim(subject)) between 1 and 60),
  kind text not null default 'check-in' check (kind in ('check-in', 're-check')),
  note text check (length(note) <= 500),
  after_assessment_id uuid references public.ai_assessments(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  requested_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  ai_assessment_id uuid references public.ai_assessments(id) on delete set null
);
create unique index checkin_requests_one_open_idx on public.checkin_requests(student_id, subject) where status = 'open';
alter table public.checkin_requests enable row level security;
revoke all on public.checkin_requests from public, anon, authenticated;
grant select on public.checkin_requests to authenticated;
grant all on public.checkin_requests to service_role;
create policy "checkin request read" on public.checkin_requests for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_guardian_of(student_id));
create trigger zivora_audit after insert or update or delete on public.checkin_requests
  for each row execute function public.zivora_audit();

-- The family export now includes check-in requests.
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
    'lesson_plans', 'progress_reports', 'teacher_assignments', 'observations', 'family_messages', 'checkin_requests']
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
