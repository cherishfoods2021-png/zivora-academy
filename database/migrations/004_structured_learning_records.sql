-- Zivora Academy: assessments, mastery observations and learner reflections
-- move out of the family's shared dashboard records (family_app_state) into
-- their own tables, one row per record, each linked to one learner.
-- This is what lets a child sign in later and see only their own records.
-- Apply after 001, 002 and 003. Nothing is deleted. The dashboard moves any
-- records still held in family_app_state into these tables the next time a
-- parent signs in.

begin;

-- ---------------------------------------------------------------------------
-- 1. Assessments: extend the V23 table with what the dashboard records.
-- ---------------------------------------------------------------------------
alter table public.assessment_records
  add column if not exists client_ref text,          -- the dashboard's own record id
  add column if not exists assessed_on date,         -- the date the parent entered
  add column if not exists confidence text,          -- "Support needed" in the dashboard
  add column if not exists extra jsonb not null default '{}'::jsonb,  -- any other fields, kept as they were
  add column if not exists updated_at timestamptz not null default now();
alter table public.assessment_records alter column assessment_type drop not null;
alter table public.assessment_records
  add constraint assessment_client_ref_ok check (client_ref is null or length(client_ref) between 1 and 64),
  add constraint assessment_text_sizes_ok check (
    length(subject) <= 200 and coalesce(length(topic), 0) <= 2000 and coalesce(length(assessment_type), 0) <= 200
    and coalesce(length(confidence), 0) <= 200 and coalesce(length(teacher_notes), 0) <= 20000
    and pg_column_size(extra) <= 200000 and pg_column_size(responses) <= 200000);
create unique index if not exists assessment_records_client_ref_idx
  on public.assessment_records(student_id, client_ref);

-- ---------------------------------------------------------------------------
-- 2. Mastery observations ("Mastery tracker").
-- ---------------------------------------------------------------------------
create table public.mastery_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  client_ref text check (client_ref is null or length(client_ref) between 1 and 64),
  subject text not null default '' check (length(subject) <= 200),
  skill text not null default '' check (length(skill) <= 500),
  status text check (length(status) <= 200),
  evidence text check (length(evidence) <= 20000),
  observed_on date,
  extra jsonb not null default '{}'::jsonb check (pg_column_size(extra) <= 200000),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, client_ref)
);
create index mastery_records_student_date_idx on public.mastery_records(student_id, observed_on desc);

-- ---------------------------------------------------------------------------
-- 3. Learner reflections ("My learning space": what I learned, how I felt).
-- ---------------------------------------------------------------------------
create table public.learner_reflections (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  client_ref text check (client_ref is null or length(client_ref) between 1 and 64),
  reflected_on date,
  learned text check (length(learned) <= 20000),
  challenge text check (length(challenge) <= 20000),
  feeling text check (length(feeling) <= 200),
  extra jsonb not null default '{}'::jsonb check (pg_column_size(extra) <= 200000),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, client_ref)
);
create index learner_reflections_student_date_idx on public.learner_reflections(student_id, reflected_on desc);

-- ---------------------------------------------------------------------------
-- 4. Who saved it. Always the signed-in user, set by the database, and kept
--    when the record is later edited (002 only covered new assessments).
-- ---------------------------------------------------------------------------
create or replace function public.zivora_stamp_record()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      if tg_table_name = 'assessment_records' then new.assessed_by := auth.uid();
      else new.recorded_by := auth.uid(); end if;
    end if;
  else
    if tg_table_name = 'assessment_records' then new.assessed_by := old.assessed_by;
    else
      new.recorded_by := old.recorded_by;
      new.created_at := old.created_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.zivora_stamp_record() from public, anon, authenticated;

drop trigger if exists zivora_assessed_by on public.assessment_records;   -- replaced by the one below
create trigger zivora_stamp before insert or update on public.assessment_records
  for each row execute function public.zivora_stamp_record();
create trigger zivora_stamp before insert or update on public.mastery_records
  for each row execute function public.zivora_stamp_record();
create trigger zivora_stamp before insert or update on public.learner_reflections
  for each row execute function public.zivora_stamp_record();

-- ---------------------------------------------------------------------------
-- 5. Who can see and change what (Row Level Security).
--    Guardian = a parent in the learner's family. Teacher = assigned to that
--    learner. Learner = the child signed in as themselves.
-- ---------------------------------------------------------------------------
create or replace function public.zivora_is_guardian_of(target_student uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.students s
    join public.family_members fm on fm.family_id = s.family_id
    where s.id = target_student and fm.profile_id = auth.uid() and fm.member_role = 'guardian'
  );
$$;
revoke execute on function public.zivora_is_guardian_of(uuid) from anon;
grant execute on function public.zivora_is_guardian_of(uuid) to authenticated;

-- Assessments: 001/002 already give read to guardians, teachers, the learner,
-- and insert/update to guardians and teachers. The dashboard also deletes.
create policy "assessment guardian delete" on public.assessment_records for delete
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_admin());

-- Mastery: guardians manage; assigned teachers read, add and edit; the learner reads.
alter table public.mastery_records enable row level security;
create policy "mastery read" on public.mastery_records for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_student_self(student_id));
create policy "mastery insert" on public.mastery_records for insert
  with check (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
create policy "mastery update" on public.mastery_records for update
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id))
  with check (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
create policy "mastery delete" on public.mastery_records for delete
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id));

-- Reflections are the learner's own words: guardians manage them, the learner
-- reads and adds their own, assigned teachers read them.
alter table public.learner_reflections enable row level security;
create policy "reflection read" on public.learner_reflections for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_student_self(student_id));
create policy "reflection insert" on public.learner_reflections for insert
  with check (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_student_self(student_id));
create policy "reflection update" on public.learner_reflections for update
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id))
  with check (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id));
create policy "reflection delete" on public.learner_reflections for delete
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id));

commit;
