-- Migration 016: check-in levels I and J (Mastery Framework v1.1, Stage 5
-- Secondary, about age 13-15). Widens the two level checks on ai_assessments
-- from A-H to A-J. No data changes: every existing row is A-H and still passes.
begin;

alter table public.ai_assessments drop constraint if exists ai_assessments_start_level_check;
alter table public.ai_assessments drop constraint if exists ai_assessments_current_level_check;
alter table public.ai_assessments add constraint ai_assessments_start_level_check check (start_level ~ '^[A-J]$');
alter table public.ai_assessments add constraint ai_assessments_current_level_check check (current_level ~ '^[A-J]$');

commit;
