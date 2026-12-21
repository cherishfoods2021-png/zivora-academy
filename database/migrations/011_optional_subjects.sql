-- Zivora Academy: optional subjects per learner (Mastery Framework, section 7).
-- Islamic studies is a framework subject that the family chooses for each
-- learner. It is off for every learner until a parent turns it on. Parents (and
-- admins) can change it through the existing students update policy; a learner
-- login cannot (learners have no update policy on students). The server checks
-- this list before offering the subject in check-ins, the tutor and pathways.
-- Apply after 001-010. Nothing is deleted.

begin;

alter table public.students
  add column optional_subjects text[] not null default '{}'
  check (optional_subjects <@ array['Islamic studies']::text[]);

commit;
