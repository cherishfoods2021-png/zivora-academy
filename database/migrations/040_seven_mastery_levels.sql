-- 040: seven mastery levels (Mastery Framework v1.2, the owner's choice of
-- 23 Dec 2026). The five labels become seven:
--   Not assessed              -> Not assessed
--   Introduced                -> Introduced
--   Practising                -> Developing, or Supported understanding (right
--                                with help at least twice, latest attempt right,
--                                not yet twice on their own)
--   Nearly secure             -> Demonstrated independently
--   Mastered independently    -> Secure mastery, or Retention confirmed (still
--                                right on their own on 3+ days over 3+ weeks)
-- A label alone cannot tell Developing from Supported understanding, or Secure
-- mastery from Retention confirmed, so saved rows move to the first of each
-- pair here, and the server's next recalculation from the evidence
-- (server/mastery-core.js) puts each skill at its exact level. Every change is
-- kept in the change log with the old label. A teacher's decisions stay as
-- written except for the label's new name.

alter table public.skill_progress drop constraint if exists skill_progress_status_check;
alter table public.mastery_decisions drop constraint if exists mastery_decisions_ai_status_check;
alter table public.mastery_decisions drop constraint if exists mastery_decisions_teacher_status_check;

update public.skill_progress set status = case status
  when 'Practising' then 'Developing'
  when 'Nearly secure' then 'Demonstrated independently'
  when 'Mastered independently' then 'Secure mastery' else status end
where status in ('Practising', 'Nearly secure', 'Mastered independently');

-- Decisions are kept as written (027); only the label's name changes here.
alter table public.mastery_decisions disable trigger zivora_mastery_decision_fixed;
update public.mastery_decisions set
  ai_status = case ai_status when 'Practising' then 'Developing' when 'Nearly secure' then 'Demonstrated independently'
                             when 'Mastered independently' then 'Secure mastery' else ai_status end,
  teacher_status = case teacher_status when 'Practising' then 'Developing' when 'Nearly secure' then 'Demonstrated independently'
                             when 'Mastered independently' then 'Secure mastery' else teacher_status end
where ai_status in ('Practising', 'Nearly secure', 'Mastered independently')
   or teacher_status in ('Practising', 'Nearly secure', 'Mastered independently');
alter table public.mastery_decisions enable trigger zivora_mastery_decision_fixed;

alter table public.skill_progress add constraint skill_progress_status_check check (status in
  ('Not assessed', 'Introduced', 'Developing', 'Supported understanding', 'Demonstrated independently', 'Secure mastery', 'Retention confirmed'));
alter table public.mastery_decisions add constraint mastery_decisions_ai_status_check check (ai_status in
  ('Not assessed', 'Introduced', 'Developing', 'Supported understanding', 'Demonstrated independently', 'Secure mastery', 'Retention confirmed'));
alter table public.mastery_decisions add constraint mastery_decisions_teacher_status_check check (teacher_status in
  ('Introduced', 'Developing', 'Supported understanding', 'Demonstrated independently', 'Secure mastery', 'Retention confirmed'));
