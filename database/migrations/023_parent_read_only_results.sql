-- 023: parents read teacher-approved results but do not change them
-- (parent portal, part one: permissions).
-- Since migration 001 a family member could add, change or delete any
-- assessment record for their children, including the records made when the
-- learner's teacher approves an AI check-in (ai_assessment_id is set). The
-- owner's decisions of 20 Dec 2026 say assessments are run by the AI and
-- approved by the learner's teacher, and history is appended, not rewritten.
-- From now on:
--   - an approved check-in record is changed only by the learner's teacher or
--     an admin, and deleted only by an admin;
--   - a family member still adds, changes and deletes the dashboard's own
--     parent entries (no ai_assessment_id), as before, so the older dashboard
--     records keep syncing.
-- Only policies change. No row is changed or removed.

drop policy if exists "assessment access insert" on public.assessment_records;
create policy "assessment access insert" on public.assessment_records for insert
with check (
  public.zivora_is_admin()
  or public.zivora_is_teacher_of(student_id)
  or (ai_assessment_id is null
      and public.zivora_is_family_member((select s.family_id from public.students s where s.id = student_id)))
);

drop policy if exists "assessment access update" on public.assessment_records;
create policy "assessment access update" on public.assessment_records for update
using (
  public.zivora_is_admin()
  or public.zivora_is_teacher_of(student_id)
  or (ai_assessment_id is null
      and public.zivora_is_family_member((select s.family_id from public.students s where s.id = student_id)))
)
with check (
  public.zivora_is_admin()
  or public.zivora_is_teacher_of(student_id)
  or (ai_assessment_id is null
      and public.zivora_is_family_member((select s.family_id from public.students s where s.id = student_id)))
);

drop policy if exists "assessment guardian delete" on public.assessment_records;
create policy "assessment guardian delete" on public.assessment_records for delete
using (
  public.zivora_is_admin()
  or (ai_assessment_id is null and public.zivora_is_guardian_of(student_id))
);
