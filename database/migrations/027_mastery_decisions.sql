-- 027: teacher portal, part three: mastery decisions.
-- Zivora works out each skill's level from the evidence (009). The learner's
-- teacher can now confirm that level, lower it with a reason (for example a
-- right answer that came after help the record missed), or ask for more
-- practice. A teacher cannot raise a level above what the evidence shows:
-- mastery still comes only from evidence (CLAUDE.md, 015).
-- Decisions are kept as history: never edited or deleted (a later decision
-- replaces an earlier one, and new evidence after a decision brings the
-- evidence's level back). Only the server writes them, after checking who
-- asks. The learner's guardians and teacher, and admins, read them; children
-- read none.

create table public.mastery_decisions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  skill_key text not null check (length(skill_key) between 1 and 200),
  skill text not null check (length(skill) between 1 and 200),
  decision text not null check (decision in ('confirm', 'lower', 'more_practice')),
  ai_status text not null check (ai_status in ('Not assessed', 'Introduced', 'Practising', 'Nearly secure', 'Mastered independently')),
  teacher_status text check (teacher_status in ('Introduced', 'Practising', 'Nearly secure', 'Mastered independently')),
  reason text check (length(reason) <= 1000),
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  decided_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (decision <> 'lower' or (teacher_status is not null and length(trim(coalesce(reason, ''))) > 0)),
  check (decision <> 'more_practice' or teacher_status is null)
);
create index mastery_decisions_skill_idx on public.mastery_decisions(student_id, subject, skill_key, created_at desc);

alter table public.mastery_decisions enable row level security;
revoke all on public.mastery_decisions from public, anon, authenticated;
grant select on public.mastery_decisions to authenticated;
grant select, insert on public.mastery_decisions to service_role;
create policy "mastery decision read" on public.mastery_decisions for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_guardian_of(student_id));
-- Kept as written: nobody changes a decision (deleting a family still removes them).
create or replace function public.zivora_mastery_decision_fixed()
returns trigger language plpgsql as $$
begin raise exception 'A mastery decision cannot be changed; record a new one.'; end $$;
create trigger zivora_mastery_decision_fixed before update on public.mastery_decisions
  for each row execute function public.zivora_mastery_decision_fixed();
create trigger zivora_audit after insert or update or delete on public.mastery_decisions
  for each row execute function public.zivora_audit();

-- The family export now includes mastery decisions.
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
    'lesson_plans', 'progress_reports', 'teacher_assignments', 'observations', 'family_messages', 'checkin_requests', 'mastery_decisions']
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
