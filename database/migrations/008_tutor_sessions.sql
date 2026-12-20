-- Zivora Academy: the AI tutor in each child's learner space.
-- A child picks a subject and learns with the tutor. The Zivora server loads
-- what the tutor needs from the child's own records (age, learning notes,
-- latest assessments, skills, the last sessions' next steps), keeps the
-- conversation here, and at the end writes a summary: what was worked on, what
-- the child did on their own and with help, and where to carry on next time.
-- The next session starts from that point.
-- Apply after 001-007. Nothing is deleted.

begin;

create table public.tutor_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null check (length(subject) between 1 and 60),
  status text not null default 'open' check (status in ('open', 'finished')),
  goal text check (length(goal) <= 500),                 -- the small goal for this session
  -- The conversation the child saw: [{role: "assistant" | "user", text, at}]
  transcript jsonb not null default '[]'::jsonb check (jsonb_typeof(transcript) = 'array' and pg_column_size(transcript) <= 300000),
  -- Each attempt the child made at a task: {objective, task, response, result, support, note, at}.
  -- result: correct | partially_correct | incorrect | not_attempted | unclear
  -- support: independent | prompt | hint | explanation | worked_example
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array' and pg_column_size(evidence) <= 200000),
  -- End-of-session summary for parents and teachers, and the next step.
  summary jsonb not null default '{}'::jsonb check (pg_column_size(summary) <= 50000),
  continuation_point text check (length(continuation_point) <= 1500),
  end_reason text check (length(end_reason) <= 200),
  wellbeing_flag text check (length(wellbeing_flag) <= 2000),
  learner_messages int not null default 0,
  ai_calls int not null default 0,
  usage jsonb not null default '{}'::jsonb,
  ai_model text check (length(ai_model) <= 100),
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);
create index tutor_sessions_student_idx on public.tutor_sessions(student_id, started_at desc);
-- One open tutor session per learner at a time.
create unique index tutor_sessions_one_open_idx on public.tutor_sessions(student_id) where status = 'open';

-- Only the server writes these (service_role key). Parents in the family, the
-- learner's teacher and admins read them. The child gets their own
-- conversation back through the server, not from this table.
alter table public.tutor_sessions enable row level security;
create policy "tutor session read" on public.tutor_sessions for select
  using (public.zivora_is_admin() or public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
revoke insert, update, delete on public.tutor_sessions from anon, authenticated;

create or replace function public.zivora_touch_tutor_session()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at := now(); return new; end; $$;
create trigger zivora_touch before update on public.tutor_sessions
  for each row execute function public.zivora_touch_tutor_session();

commit;
