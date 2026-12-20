-- Zivora Academy: AI-drafted learning pathways (syllabi), lesson plans and
-- progress reports (AI agent blueprint 3.3, 3.4, 3.5, 11C and 12).
-- The AI drafts from the learner's recorded evidence; a parent or the
-- learner's teacher reviews and approves a pathway before it becomes the
-- active programme. Old versions are kept with the reason for each change.
-- Lesson plans record what was actually taught. Reports are generated from
-- recorded evidence only and say where it is incomplete.
-- Only the Zivora server writes these tables (service_role key).
-- Apply after 001-009. Nothing is deleted.

begin;

-- 1. Learning pathways (one learner, one subject, many versions). A new table:
--    001's learning_pathways (one unversioned row per subject) was never used.
create table public.pathway_versions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  version int not null check (version >= 1),
  status text not null default 'draft' check (status in ('draft', 'approved', 'superseded', 'rejected')),
  content jsonb not null default '{}'::jsonb check (pg_column_size(content) <= 200000),
  request jsonb not null default '{}'::jsonb check (pg_column_size(request) <= 20000),  -- goals, time and reason given
  change_reason text check (length(change_reason) <= 2000),
  evidence_used jsonb not null default '{}'::jsonb check (pg_column_size(evidence_used) <= 50000),
  requested_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (length(review_note) <= 5000),
  ai_model text check (length(ai_model) <= 100),
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (student_id, subject, version)
);
create unique index pathway_versions_one_active_idx on public.pathway_versions(student_id, subject) where status = 'approved';

-- 2. Lesson plans, and what was actually taught.
create table public.lesson_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  pathway_id uuid references public.pathway_versions(id) on delete set null,
  subject text not null check (length(subject) between 1 and 60),
  unit text check (length(unit) <= 300),
  status text not null default 'planned' check (status in ('planned', 'delivered', 'partly_delivered', 'not_delivered')),
  plan jsonb not null default '{}'::jsonb check (pg_column_size(plan) <= 100000),
  delivery jsonb not null default '{}'::jsonb check (pg_column_size(delivery) <= 20000),
  requested_by uuid references public.profiles(id) on delete set null,
  ai_model text check (length(ai_model) <= 100),
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lesson_plans_student_idx on public.lesson_plans(student_id, created_at desc);

-- 3. Progress reports (weekly or termly), from recorded evidence.
create table public.progress_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null default 'weekly' check (kind in ('weekly', 'termly')),
  period_start date not null,
  period_end date not null check (period_end >= period_start),
  facts jsonb not null default '{}'::jsonb check (pg_column_size(facts) <= 100000),     -- counts worked out by the server
  content jsonb not null default '{}'::jsonb check (pg_column_size(content) <= 100000), -- the AI's write-up
  requested_by uuid references public.profiles(id) on delete set null,
  ai_model text check (length(ai_model) <= 100),
  usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index progress_reports_student_idx on public.progress_reports(student_id, period_end desc);

-- Parents in the family, the learner's teacher and admins read all three.
-- Children read none of them directly.
alter table public.pathway_versions enable row level security;
alter table public.lesson_plans enable row level security;
alter table public.progress_reports enable row level security;
create policy "pathway read" on public.pathway_versions for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
create policy "lesson plan read" on public.lesson_plans for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
create policy "report read" on public.progress_reports for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
revoke insert, update, delete on public.pathway_versions, public.lesson_plans, public.progress_reports from anon, authenticated;

create or replace function public.zivora_touch_lesson_plan()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at := now(); return new; end; $$;
create trigger zivora_touch before update on public.lesson_plans
  for each row execute function public.zivora_touch_lesson_plan();

commit;
