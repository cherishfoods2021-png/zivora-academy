-- 015: observation records (docs/MASTERY_FRAMEWORK.md section 6, decided by
-- the owner 21 Dec 2026). A parent or the learner's teacher records what they
-- saw the child do away from the screen (reading aloud, a practical task,
-- speaking), against a framework objective, with the support given.
-- Observations count toward a skill like any attempt, but Mastered
-- independently also needs at least one independent success in an AI check,
-- so mastery never rests on observation alone (server/mastery-core.js).
-- Append-only: a mistake is corrected by adding a new observation, never by
-- editing the old one (docs/ASSESSMENT_GUIDELINES.md). Children never see them.

create table public.observations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  objective_id text not null check (objective_id ~ '^[a-z_]+\.[a-z_]+\.[0-9]+\.[0-9]+$'),
  objective text not null check (length(objective) between 1 and 300),
  observed_on date not null,
  result text not null check (result in ('correct', 'partially_correct', 'incorrect', 'not_attempted')),
  support text not null check (support in ('independent', 'prompt', 'hint', 'explanation', 'not_yet_able')),
  note text not null default '' check (length(note) <= 1000),
  recorded_by uuid references public.profiles(id) on delete set null,
  recorder_role text not null check (recorder_role in ('parent', 'teacher', 'admin')),
  created_at timestamptz not null default now()
);
create index observations_student_idx on public.observations (student_id, observed_on desc);

alter table public.observations enable row level security;
revoke all on public.observations from public, anon, authenticated, service_role;
grant select, insert on public.observations to authenticated;
grant select on public.observations to service_role;

create policy "observation read" on public.observations for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
create policy "observation add" on public.observations for insert to authenticated
  with check (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));

-- Who recorded it, and in which role, is set by the database, never the browser.
-- Not in the future, and not more than a year back.
create or replace function public.zivora_observation_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.recorded_by := auth.uid();
  new.created_at := now();
  new.recorder_role := case
    when public.zivora_is_teacher_of(new.student_id) then 'teacher'
    when public.zivora_is_guardian_of(new.student_id) then 'parent'
    else 'admin' end;
  if new.observed_on > (now() at time zone 'Asia/Karachi')::date + 1 then
    raise exception 'An observation cannot be dated in the future';
  end if;
  if new.observed_on < current_date - 366 then
    raise exception 'An observation must be from the last year';
  end if;
  return new;
end $$;
revoke execute on function public.zivora_observation_stamp() from public, anon, authenticated;
create trigger zivora_observation_stamp before insert on public.observations
  for each row execute function public.zivora_observation_stamp();

create trigger zivora_audit after insert or update or delete on public.observations
  for each row execute function public.zivora_audit();

-- The family export (migration 014) now includes observations.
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
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]') from audit_log l
                  where l.family_id = target_family or l.student_id = any(sids)));
  foreach t in array array[
    'assessment_records', 'learning_sessions', 'learning_pathways', 'mastery_records', 'learner_reflections',
    'learner_logins', 'ai_assessments', 'tutor_sessions', 'skill_progress', 'pathway_versions',
    'lesson_plans', 'progress_reports', 'teacher_assignments', 'observations']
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
