-- 041: learner avatars (Zivora character world, phase 1; owner's picks,
-- 23 Dec 2026: human avatars for the children, drawn in 3D after the owner
-- tried a sample, with a 2D drawing as backup). Nothing existing changes.
--
-- learner_avatars: one row per learner with the look they chose in their own
-- learning space (face, skin tone, hair, clothes, extras, expression). The
-- look is a small set of choices, never a picture or free text: every value
-- is a short lower-case word that the page maps to Zivora's own drawings, and
-- anything it doesn't know is drawn with a default.
-- Written only by the child's own login, and changeable at any time. Read by
-- the child, their guardians, their assigned teacher and an admin.
-- Who changed it, and when, comes from the database, not the browser.

create or replace function public.zivora_avatar_look_ok(look jsonb)
returns boolean language sql immutable set search_path = public as $$
  select jsonb_typeof(look) = 'object'
     and pg_column_size(look) <= 1000
     and (select count(*) from jsonb_object_keys(look)) <= 20
     and not exists (
       select 1 from jsonb_each(look) e
       where not (e.key ~ '^[a-zA-Z]{1,20}$'
                  and ((jsonb_typeof(e.value) = 'string' and (e.value #>> '{}') ~ '^[a-z0-9-]{1,24}$')
                       or (e.key = 'v' and jsonb_typeof(e.value) = 'number'))))
$$;

create table public.learner_avatars (
  student_id uuid primary key references public.students(id) on delete cascade,
  look jsonb not null check (public.zivora_avatar_look_ok(look)),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.zivora_avatar_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  elsif new.student_id is distinct from old.student_id or new.created_at is distinct from old.created_at then
    raise exception 'An avatar stays with the learner who made it.';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.zivora_avatar_stamp() from public, anon, authenticated;
create trigger zivora_avatar_stamp before insert or update on public.learner_avatars
  for each row execute function public.zivora_avatar_stamp();

alter table public.learner_avatars enable row level security;
revoke all on public.learner_avatars from public, anon, authenticated;
grant select, insert on public.learner_avatars to authenticated;
grant update (look) on public.learner_avatars to authenticated;
grant select on public.learner_avatars to service_role;

create policy "avatar read" on public.learner_avatars for select to authenticated
  using (public.zivora_is_student_self(student_id) or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "avatar add" on public.learner_avatars for insert to authenticated
  with check (public.zivora_is_student_self(student_id));
create policy "avatar change" on public.learner_avatars for update to authenticated
  using (public.zivora_is_student_self(student_id))
  with check (public.zivora_is_student_self(student_id));

create trigger zivora_audit after insert or update or delete on public.learner_avatars
  for each row execute function public.zivora_audit();

-- The family export now also includes each child's avatar. It keeps every
-- table 038 listed (and the learner portal's attendance_records and
-- project_photos from 035 and 036); a table that does not exist yet is skipped.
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
    'teacher_assistant_requests', 'learner_avatars']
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
