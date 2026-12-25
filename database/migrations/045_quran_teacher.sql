-- 045: a Quran-only teacher (owner's ask, 25 Dec 2026: "notes for teacher so
-- that she can give feedback, assignment etc for each kid that directly go to
-- the kids portal and also to admin"). Nothing existing changes.
--
-- The children's Quran teacher is outside the academy, so she must see Quran
-- and nothing else of theirs. A normal teacher link (teacher_assignments)
-- opens every record of a learner; this one opens only:
--   - the learner's first name, through zivora_quran_learners() (no birth
--     date, notes or anything else from students);
--   - the weekly Quran notes and the surahs and duas learned by heart (042),
--     which she reads and writes like a parent;
--   - notes and small tasks for the learner (032) with the subject "Quran",
--     which she writes and can take back; the learner sees them on their
--     home, their family in My children, and admins on the admin page. She
--     reads only the Quran notes, never other teachers' notes.
-- quran_teachers: which account teaches Quran to which learner. Only an
-- owner or academic admin adds or removes a link. Read by that teacher, the
-- learner's guardians and admins.
create table public.quran_teachers (
  teacher_profile_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (teacher_profile_id, student_id)
);

create or replace function public.zivora_is_quran_teacher_of(target_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.quran_teachers q
                where q.teacher_profile_id = auth.uid() and q.student_id = target_student);
$$;
revoke execute on function public.zivora_is_quran_teacher_of(uuid) from public, anon;
grant execute on function public.zivora_is_quran_teacher_of(uuid) to authenticated;

-- The learners a Quran teacher teaches: id and first name only.
create or replace function public.zivora_quran_learners()
returns table (id uuid, display_name text) language sql stable security definer set search_path = public as $$
  select s.id, s.display_name from public.students s
  join public.quran_teachers q on q.student_id = s.id
  where q.teacher_profile_id = auth.uid() and s.enrolment_status <> 'withdrawn'
  order by s.created_at;
$$;
revoke execute on function public.zivora_quran_learners() from public, anon;
grant execute on function public.zivora_quran_learners() to authenticated;

alter table public.quran_teachers enable row level security;
revoke all on public.quran_teachers from public, anon, authenticated;
grant select, insert, delete on public.quran_teachers to authenticated;
grant select on public.quran_teachers to service_role;
create policy "quran teacher read" on public.quran_teachers for select to authenticated
  using (teacher_profile_id = auth.uid() or public.zivora_is_guardian_of(student_id) or public.zivora_is_admin());
-- The teacher must be a teacher account, never a learner's own login.
create policy "quran teacher add" on public.quran_teachers for insert to authenticated
  with check (public.zivora_is_admin()
    and exists (select 1 from public.profiles p where p.id = teacher_profile_id and p.role = 'teacher')
    and not exists (select 1 from public.students s where s.profile_id = teacher_profile_id));
create policy "quran teacher remove" on public.quran_teachers for delete to authenticated
  using (public.zivora_is_admin());
create trigger zivora_audit after insert or update or delete on public.quran_teachers
  for each row execute function public.zivora_audit();

-- The weekly Quran notes and what was learned by heart (042).
create policy "quran note quran teacher read" on public.quran_notes for select to authenticated
  using (public.zivora_is_quran_teacher_of(student_id));
create policy "quran note quran teacher add" on public.quran_notes for insert to authenticated
  with check (public.zivora_is_quran_teacher_of(student_id));
create policy "quran note quran teacher change" on public.quran_notes for update to authenticated
  using (public.zivora_is_quran_teacher_of(student_id)) with check (public.zivora_is_quran_teacher_of(student_id));
create policy "quran memorised quran teacher read" on public.quran_memorised for select to authenticated
  using (public.zivora_is_quran_teacher_of(student_id));
create policy "quran memorised quran teacher add" on public.quran_memorised for insert to authenticated
  with check (public.zivora_is_quran_teacher_of(student_id));
create policy "quran memorised quran teacher change" on public.quran_memorised for update to authenticated
  using (public.zivora_is_quran_teacher_of(student_id)) with check (public.zivora_is_quran_teacher_of(student_id));

-- Notes and small tasks for the learner (032), only with the subject "Quran".
-- Taking one back is limited to her own notes; the note's words stay as
-- written (032's stamp trigger).
create policy "learner note quran teacher read" on public.learner_notes for select to authenticated
  using (subject = 'Quran' and public.zivora_is_quran_teacher_of(student_id));
create policy "learner note quran teacher add" on public.learner_notes for insert to authenticated
  with check (subject = 'Quran' and public.zivora_is_quran_teacher_of(student_id));
create policy "learner note quran teacher take back" on public.learner_notes for update to authenticated
  using (subject = 'Quran' and author_id = auth.uid() and public.zivora_is_quran_teacher_of(student_id))
  with check (subject = 'Quran' and author_id = auth.uid() and public.zivora_is_quran_teacher_of(student_id));

-- The family export now also lists the learners' Quran teacher links. It keeps
-- every table 042 listed; a table that does not exist yet is skipped.
create or replace function public.zivora_export_family(target_family uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  sids uuid[];
  out jsonb;
  t text;
  rows jsonb;
begin
  if not exists (select 1 from family_groups where id = target_family) then
    raise exception 'No family with id %', target_family;
  end if;
  select coalesce(array_agg(id), '{}') into sids from students where family_id = target_family;
  out := jsonb_build_object(
    'exported_at', now(),
    'family', (select to_jsonb(f) from family_groups f where f.id = target_family),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                  'profile_id', fm.profile_id, 'member_role', fm.member_role, 'relationship', fm.relationship,
                  'display_name', p.display_name, 'email', u.email)), '[]')
                from family_members fm join profiles p on p.id = fm.profile_id
                left join auth.users u on u.id = fm.profile_id
                where fm.family_id = target_family),
    'students', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from students s where s.family_id = target_family),
    'consents', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from consents c where c.family_id = target_family),
    'dashboard_records', (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from family_app_state a where a.family_id = target_family),
    'fees', (select coalesce(jsonb_agg(to_jsonb(fi)), '[]') from fee_invoices fi where fi.family_id = target_family),
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]') from audit_log l
                  where l.family_id = target_family or l.student_id = any(sids)));
  foreach t in array array[
    'assessment_records', 'learning_sessions', 'learning_pathways', 'mastery_records', 'learner_reflections',
    'learner_logins', 'ai_assessments', 'tutor_sessions', 'skill_progress', 'pathway_versions',
    'lesson_plans', 'progress_reports', 'teacher_assignments', 'observations', 'family_messages', 'checkin_requests', 'mastery_decisions',
    'support_plans', 'support_plan_steps', 'journal_entries', 'resource_shares', 'teacher_meetings',
    'learner_projects', 'project_comments', 'learner_notes', 'attendance_records', 'project_photos',
    'teacher_assistant_requests', 'learner_avatars', 'quran_notes', 'quran_memorised', 'quran_teachers']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where x.student_id = any($1)', t)
        into rows using sids;
      out := out || jsonb_build_object(t, rows);
    end if;
  end loop;
  return out;
end $$;
revoke execute on function public.zivora_export_family(uuid) from public, anon, authenticated, service_role;
