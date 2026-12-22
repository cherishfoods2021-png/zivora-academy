-- 018: the academy admin no longer reads children's tutor conversations
-- (owner decision 22 Dec 2026, "privacy and records").
--
-- Until now any admin could read every tutor session, including the child's
-- own words. A tutor session is now read only by the learner's guardians and
-- the learner's assigned teacher; an admin who is also the learner's teacher
-- still sees it as their teacher. The server keeps using its own key for the
-- summaries it needs (mastery, plans, the admin dashboard's counts).
--
-- The audit log keeps short changed values, which for a tutor session can be
-- the child's words, so the admin's read of the audit log leaves out tutor
-- session entries. Guardians still see every entry about their own children.
-- Check-in conversations stay readable by an admin, who may approve results.
-- Nothing is deleted.

drop policy if exists "tutor session read" on public.tutor_sessions;
create policy "tutor session read" on public.tutor_sessions for select
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));

drop policy if exists "audit read guardian or admin" on public.audit_log;
create policy "audit read guardian or admin" on public.audit_log for select to authenticated
  using ((public.zivora_is_admin() and table_name <> 'tutor_sessions')
         or (student_id is not null and public.zivora_is_guardian_of(student_id)));
