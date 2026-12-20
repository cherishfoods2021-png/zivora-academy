-- Zivora Academy: assessments run by the AI agent.
-- A child takes a check-in in their learner space; the Zivora server asks the
-- AI for each question, marks each answer and keeps the session here. Parents
-- (and assigned teachers) review the result; children never see marks, levels
-- or assessment records.
-- Apply after 001-005. Nothing is deleted.

begin;

-- 1. Children read no assessment record (already so after 005; kept here so 006 is safe on its own).
drop policy if exists "student self assessment read" on public.assessment_records;

-- 2. One row per AI check-in. Only the server writes these (service_role key);
--    nobody signed in to the app can insert, change or delete them directly.
create table public.ai_assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  status text not null default 'in_progress'
    check (status in ('in_progress', 'awaiting_review', 'approved', 'discarded')),
  age_used int check (age_used between 3 and 19),
  start_level text not null check (start_level ~ '^[A-H]$'),
  current_level text not null check (current_level ~ '^[A-H]$'),
  -- Each question: {n, level, question, answer, mark ("correct" | "supported" | "not_yet"), note}
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and pg_column_size(items) <= 200000),
  -- The conversation the child saw, so the AI can continue it.
  transcript jsonb not null default '[]'::jsonb check (jsonb_typeof(transcript) = 'array' and pg_column_size(transcript) <= 200000),
  ai_calls int not null default 0,
  end_reason text check (length(end_reason) <= 200),
  wellbeing_flag text check (length(wellbeing_flag) <= 2000),   -- set if the child seemed upset
  result jsonb not null default '{}'::jsonb check (pg_column_size(result) <= 100000),  -- levels and the 7-part report
  ai_model text check (length(ai_model) <= 100),
  assessment_record_id uuid references public.assessment_records(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (length(review_note) <= 5000),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);
create index ai_assessments_student_idx on public.ai_assessments(student_id, started_at desc);
-- At most one unfinished check-in per learner and subject.
create unique index ai_assessments_one_open_idx on public.ai_assessments(student_id, subject) where status = 'in_progress';

alter table public.ai_assessments enable row level security;
create policy "ai assessment read" on public.ai_assessments for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
revoke insert, update, delete on public.ai_assessments from anon, authenticated;

create or replace function public.zivora_touch_ai_assessment()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at := now(); return new; end; $$;
create trigger zivora_touch before update on public.ai_assessments
  for each row execute function public.zivora_touch_ai_assessment();

-- 3. Mark which assessment records the AI wrote (shown to parents as "AI").
alter table public.assessment_records
  add column if not exists ai_assessment_id uuid references public.ai_assessments(id) on delete set null;

commit;
