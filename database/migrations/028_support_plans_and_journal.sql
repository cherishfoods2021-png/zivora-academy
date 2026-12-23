-- 028: teacher portal, part four: support plans (interventions) and the
-- teacher's observation journal. The learning timeline is built from records
-- that already exist, so it needs no table.
-- 1. Support plans: the learner's teacher (or an admin) writes down a learning
--    gap as the evidence shows it (never a label about the child), a plan, a
--    follow-up date, the steps taken (practice, re-check, review, note), and the
--    outcome when they close it. Steps are kept as written.
-- 2. Journal: dated notes by the learner's teacher (or an admin) about what
--    they saw, in seven areas, with what happened kept apart from what they
--    think it means. Kept as written, with who wrote it.
-- The learner's guardians read both; children read neither. Who wrote each
-- row, and when, come from the database, never from the browser.

create table public.support_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(trim(subject)) between 1 and 60),
  skill text check (length(skill) <= 200),
  gap text not null check (length(trim(gap)) between 1 and 1000),
  plan text check (length(plan) <= 2000),
  follow_up_on date,
  status text not null default 'open' check (status in ('open', 'closed')),
  outcome text check (length(outcome) <= 2000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  check (status = 'open' or length(trim(coalesce(outcome, ''))) > 0)
);
create index support_plans_student_idx on public.support_plans(student_id, created_at desc);

create table public.support_plan_steps (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.support_plans(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  kind text not null check (kind in ('practice', 're-check', 'review', 'note')),
  body text not null check (length(trim(body)) between 1 and 2000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index support_plan_steps_plan_idx on public.support_plan_steps(plan_id, created_at);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  area text not null check (area in ('academic', 'reasoning', 'creativity', 'communication', 'collaboration', 'responsibility', 'practical life skills')),
  observed_on date not null,
  what_happened text not null check (length(trim(what_happened)) between 1 and 2000),
  interpretation text check (length(interpretation) <= 1000),
  author_id uuid references public.profiles(id) on delete set null,
  author_name text check (length(author_name) <= 120),
  created_at timestamptz not null default now()
);
create index journal_entries_student_idx on public.journal_entries(student_id, observed_on desc);

-- Stamps: who and when from the database.
create or replace function public.zivora_support_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now(); new.updated_at := now(); new.status := 'open';
    new.outcome := null; new.closed_at := null;
  else
    if new.student_id is distinct from old.student_id or new.gap is distinct from old.gap or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at or new.subject is distinct from old.subject then
      raise exception 'The learner, subject and gap of a support plan stay as first written.';
    end if;
    if old.status = 'closed' then raise exception 'A closed support plan cannot be changed.'; end if;
    new.updated_at := now();
    new.closed_at := case when new.status = 'closed' then now() end;
  end if;
  return new;
end $$;
revoke execute on function public.zivora_support_stamp() from public, anon, authenticated;
create trigger zivora_support_stamp before insert or update on public.support_plans
  for each row execute function public.zivora_support_stamp();

create or replace function public.zivora_support_step_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.student_id := (select p.student_id from support_plans p where p.id = new.plan_id);
  if (select p.status from support_plans p where p.id = new.plan_id) <> 'open' then
    raise exception 'Steps can be added only to an open support plan.';
  end if;
  new.created_by := auth.uid(); new.created_at := now();
  return new;
end $$;
revoke execute on function public.zivora_support_step_stamp() from public, anon, authenticated;
create trigger zivora_support_step_stamp before insert on public.support_plan_steps
  for each row execute function public.zivora_support_step_stamp();

create or replace function public.zivora_journal_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.observed_on > (now() at time zone 'Asia/Karachi')::date then raise exception 'The date seen cannot be in the future.'; end if;
  if new.observed_on < (now() at time zone 'Asia/Karachi')::date - 366 then raise exception 'The date seen must be within the last year.'; end if;
  new.author_id := auth.uid();
  new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.zivora_journal_stamp() from public, anon, authenticated;
create trigger zivora_journal_stamp before insert on public.journal_entries
  for each row execute function public.zivora_journal_stamp();

alter table public.support_plans enable row level security;
alter table public.support_plan_steps enable row level security;
alter table public.journal_entries enable row level security;
revoke all on public.support_plans, public.support_plan_steps, public.journal_entries from public, anon, authenticated;
grant select, insert on public.support_plans, public.support_plan_steps, public.journal_entries to authenticated;
grant update (plan, follow_up_on, status, outcome) on public.support_plans to authenticated;
grant select on public.support_plans, public.support_plan_steps, public.journal_entries to service_role;

create policy "support plan read" on public.support_plans for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_guardian_of(student_id));
create policy "support plan add" on public.support_plans for insert to authenticated
  with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id));
create policy "support plan change" on public.support_plans for update to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id))
  with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id));
create policy "support step read" on public.support_plan_steps for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_guardian_of(student_id));
create policy "support step add" on public.support_plan_steps for insert to authenticated
  with check (exists (select 1 from public.support_plans p where p.id = plan_id
                      and (public.zivora_is_admin() or public.zivora_is_teacher_of(p.student_id))));
create policy "journal read" on public.journal_entries for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_guardian_of(student_id));
create policy "journal add" on public.journal_entries for insert to authenticated
  with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id));

do $$
declare t text;
begin
  foreach t in array array['support_plans', 'support_plan_steps', 'journal_entries'] loop
    execute format('create trigger zivora_audit after insert or update or delete on public.%I
                    for each row execute function public.zivora_audit()', t);
  end loop;
end $$;

-- The family export now includes support plans, their steps and the journal.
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
    'support_plans', 'support_plan_steps', 'journal_entries']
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
