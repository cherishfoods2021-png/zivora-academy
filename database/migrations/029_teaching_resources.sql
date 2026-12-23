-- 029: teaching resource library. Teachers keep worksheets, videos, reading,
-- coding exercises and activities in one shared library, tagged by subject and
-- skill, and share each one with the learners they teach.
-- 1. teaching_resources: the material. Any teacher or admin can add it and read
--    the whole library; the teacher who added it (or an admin) can change or
--    archive it. A resource is a web link (https only), a file, written text, or
--    a mix. Files live in a private storage bucket that only this server opens:
--    the browser never gets a storage address, and file columns are written by
--    the server alone, after it has checked the file.
-- 2. resource_shares: which learner a resource is shared with, by whom, with an
--    optional note. Only the learner's teacher (or an admin) shares or unshares.
--    The learner's guardians and the learner themselves read what is shared with
--    that learner, and the resource itself while it is not archived.
-- Who added or shared each row, and when, come from the database.

create table public.teaching_resources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 160),
  kind text not null check (kind in ('worksheet', 'video', 'reading', 'coding', 'activity', 'link', 'other')),
  subject text not null check (length(trim(subject)) between 1 and 60),
  skill text check (length(skill) <= 200),
  level text check (length(level) <= 60),
  description text check (length(description) <= 4000),
  url text check (url is null or (length(url) <= 1000 and url ~ '^https://[^\s<>"]+$')),
  file_path text check (length(file_path) <= 300),
  file_name text check (length(file_name) <= 200),
  file_type text check (file_type is null or file_type in ('application/pdf', 'image/png', 'image/jpeg', 'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation')),
  file_size integer check (file_size is null or file_size between 1 and 10485760),
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text check (length(created_by_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (file_path is null or file_path like id::text || '/%')
);
create index teaching_resources_subject_idx on public.teaching_resources(subject, created_at desc);

create table public.resource_shares (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.teaching_resources(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  note text check (length(note) <= 500),
  shared_by uuid references public.profiles(id) on delete set null,
  shared_by_name text check (length(shared_by_name) <= 120),
  created_at timestamptz not null default now(),
  unique (resource_id, student_id)
);
create index resource_shares_student_idx on public.resource_shares(student_id, created_at desc);

-- Is this resource shared with a learner the signed-in person is a guardian of,
-- or with the signed-in learner? Used by the read policy.
create or replace function public.zivora_resource_shared_with_me(target_resource uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.resource_shares s
                 where s.resource_id = target_resource
                   and (public.zivora_is_guardian_of(s.student_id) or public.zivora_is_student_self(s.student_id)));
$$;
revoke execute on function public.zivora_resource_shared_with_me(uuid) from public, anon;
grant execute on function public.zivora_resource_shared_with_me(uuid) to authenticated, service_role;

create or replace function public.zivora_resource_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
declare server boolean := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
                          or current_setting('role', true) = 'service_role';
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_by_name := (select p.display_name from public.profiles p where p.id = auth.uid());
    new.created_at := now(); new.updated_at := now(); new.archived_at := null;
    if not server then new.file_path := null; new.file_name := null; new.file_type := null; new.file_size := null; end if;
  else
    if new.created_by is distinct from old.created_by or new.created_by_name is distinct from old.created_by_name
       or new.created_at is distinct from old.created_at then
      raise exception 'Who added a resource, and when, stay as first written.';
    end if;
    if not server and (new.file_path is distinct from old.file_path or new.file_name is distinct from old.file_name
                       or new.file_type is distinct from old.file_type or new.file_size is distinct from old.file_size) then
      raise exception 'Only the server attaches files.';
    end if;
    if new.archived_at is not null and old.archived_at is null then new.archived_at := now();
    elsif new.archived_at is not null then new.archived_at := old.archived_at; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.zivora_resource_stamp() from public, anon, authenticated;
create trigger zivora_resource_stamp before insert or update on public.teaching_resources
  for each row execute function public.zivora_resource_stamp();

create or replace function public.zivora_resource_share_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select r.archived_at from public.teaching_resources r where r.id = new.resource_id) is not null then
    raise exception 'An archived resource cannot be shared.';
  end if;
  new.shared_by := auth.uid();
  new.shared_by_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.zivora_resource_share_stamp() from public, anon, authenticated;
create trigger zivora_resource_share_stamp before insert on public.resource_shares
  for each row execute function public.zivora_resource_share_stamp();

alter table public.teaching_resources enable row level security;
alter table public.resource_shares enable row level security;
revoke all on public.teaching_resources, public.resource_shares from public, anon, authenticated;
grant select on public.teaching_resources, public.resource_shares to authenticated;
grant insert (id, title, kind, subject, skill, level, description, url) on public.teaching_resources to authenticated;
grant update (title, kind, subject, skill, level, description, url, archived_at) on public.teaching_resources to authenticated;
grant insert (id, resource_id, student_id, note), delete on public.resource_shares to authenticated;
grant select, insert, update, delete on public.teaching_resources, public.resource_shares to service_role;

create policy "resource read" on public.teaching_resources for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_any_teacher()
         or (archived_at is null and public.zivora_resource_shared_with_me(id)));
create policy "resource add" on public.teaching_resources for insert to authenticated
  with check (public.zivora_is_admin() or public.zivora_is_any_teacher());
create policy "resource change" on public.teaching_resources for update to authenticated
  using (public.zivora_is_admin() or (created_by = auth.uid() and public.zivora_is_any_teacher()))
  with check (public.zivora_is_admin() or (created_by = auth.uid() and public.zivora_is_any_teacher()));
create policy "resource share read" on public.resource_shares for select to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id)
         or public.zivora_is_guardian_of(student_id) or public.zivora_is_student_self(student_id));
create policy "resource share add" on public.resource_shares for insert to authenticated
  with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id));
create policy "resource share remove" on public.resource_shares for delete to authenticated
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id));

do $$
declare t text;
begin
  foreach t in array array['teaching_resources', 'resource_shares'] loop
    execute format('create trigger zivora_audit after insert or update or delete on public.%I
                    for each row execute function public.zivora_audit()', t);
  end loop;
end $$;

-- The private bucket for resource files. Only the server (service key) opens
-- it: there are no storage policies for signed-in users. Skipped where Supabase
-- Storage is not installed (the plain-Postgres test database).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('teaching-resources', 'teaching-resources', false, 10485760,
            array['application/pdf', 'image/png', 'image/jpeg', 'text/plain',
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
    on conflict (id) do nothing;
  end if;
end $$;

-- The family export now includes which resources were shared with each learner.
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
    'support_plans', 'support_plan_steps', 'journal_entries', 'resource_shares']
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
