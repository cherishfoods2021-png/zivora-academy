-- Zivora Academy: record how many AI tokens each check-in used, so the real
-- cost per check-in can be seen. Apply after 001-006. Nothing is deleted.
-- usage = {"input": n, "cached": n, "output": n, "reasoning": n}, added up
-- over every AI call in the check-in (questions, marks and the report).
alter table public.ai_assessments
  add column if not exists usage jsonb not null default '{}'::jsonb
  check (jsonb_typeof(usage) = 'object' and pg_column_size(usage) <= 2000);
