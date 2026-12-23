-- 036: photos of a child's project work (owner: "do these all", 23 Dec 2026).
-- Nothing existing changes.
--
-- project_photos: a child adds up to six photos to one of their own projects
-- in My projects (of their work: a model, a drawing, a science set-up). The
-- page shrinks each photo to a JPEG, and the server removes every metadata
-- block (camera, time and GPS place) before storing it in a private bucket
-- that only the server opens; the browser never gets a storage address.
-- Rows are written only by the server. Read by the same people as the
-- project: the child, their guardians, their teacher and admins. The child
-- (or an admin) can remove a photo: its file is deleted and the row keeps
-- that it was removed and when.
create table public.project_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.learner_projects(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  storage_path text not null check (length(storage_path) <= 300),
  bytes int not null check (bytes between 1 and 2097152),
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles(id) on delete set null
);
create index project_photos_project_idx on public.project_photos(project_id, created_at);

alter table public.project_photos enable row level security;
revoke all on public.project_photos from public, anon, authenticated;
grant select on public.project_photos to authenticated;
grant select, insert, update on public.project_photos to service_role;
create policy "project photo read" on public.project_photos for select to authenticated
  using (public.zivora_is_student_self(student_id) or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());

create trigger zivora_audit after insert or update or delete on public.project_photos
  for each row execute function public.zivora_audit();

-- The private bucket for the photos. Only the server (service key) opens it:
-- there are no storage policies for signed-in users. Skipped where Supabase
-- Storage isn't installed (plain PostgreSQL in the tests).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('learner-project-photos', 'learner-project-photos', false, 2097152, array['image/jpeg'])
    on conflict (id) do nothing;
  end if;
end $$;

-- The family export now includes project photos (the list of them; the
-- photo files stay in the private bucket). Tables not created yet are skipped.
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
    'learner_projects', 'project_comments', 'learner_notes', 'attendance_records', 'teacher_assistant_requests', 'project_photos']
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
