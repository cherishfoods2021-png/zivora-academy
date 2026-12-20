-- Zivora Academy: mastery worked out from evidence, with spaced recall checks.
-- One row per learner and skill, written only by the Zivora server from the
-- recorded evidence: teacher-approved AI check-ins and tutor-session attempts.
-- The status uses the blueprint's labels (section 4.3):
--   Not assessed, Introduced, Practising, Nearly secure, Mastered independently.
-- next_review is when the skill should be checked again (spaced recall), so the
-- tutor and check-ins can bring it back at the right time.
-- Apply after 001-008. Nothing is deleted.

begin;

create table public.skill_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  skill_key text not null check (length(skill_key) between 1 and 200),   -- normalised name, for matching
  skill text not null check (length(skill) between 1 and 200),           -- as first written
  status text not null check (status in ('Not assessed', 'Introduced', 'Practising', 'Nearly secure', 'Mastered independently')),
  independent_count int not null default 0,
  supported_count int not null default 0,
  not_yet_count int not null default 0,
  first_seen date,
  last_checked date,
  next_review date,
  reason text check (length(reason) <= 500),                             -- why this status, in plain words
  -- The attempts behind the status: [{source: "check-in" | "tutor", id, date, result, support}]
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array' and pg_column_size(evidence) <= 100000),
  updated_at timestamptz not null default now(),
  unique (student_id, subject, skill_key)
);
create index skill_progress_review_idx on public.skill_progress(student_id, next_review);

alter table public.skill_progress enable row level security;
create policy "skill progress read" on public.skill_progress for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
revoke insert, update, delete on public.skill_progress from anon, authenticated;

commit;
