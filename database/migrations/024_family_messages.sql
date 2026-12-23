-- 024: messages between a learner's family and their teacher
-- (parent portal, part three).
-- One conversation per learner: the learner's guardians and assigned teacher
-- write and read it. A message is a plain message or a meeting request. It is
-- kept as written: nobody edits or deletes a message (deleting the family
-- deletes them with everything else). Children, other families, other
-- teachers and the academy admin read none (like tutor conversations, 018).
-- Inside the app only: nothing is emailed.
-- The family export (014/015) now includes these messages and the family's fees.
-- Nothing existing changes.

create table public.family_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text check (length(author_name) <= 120),
  author_role text not null check (author_role in ('parent', 'teacher', 'parent and teacher')),
  kind text not null default 'message' check (kind in ('message', 'meeting_request')),
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index family_messages_student_idx on public.family_messages(student_id, created_at);

-- Who wrote it, their name and as what come from the database, never from the browser.
create or replace function public.zivora_message_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
declare g boolean; t boolean;
begin
  g := public.zivora_is_guardian_of(new.student_id);
  t := public.zivora_is_teacher_of(new.student_id);
  new.author_id := auth.uid();
  new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.author_role := case when g and t then 'parent and teacher' when t then 'teacher' else 'parent' end;
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.zivora_message_stamp() from public, anon, authenticated;
create trigger zivora_message_stamp before insert on public.family_messages
  for each row execute function public.zivora_message_stamp();

alter table public.family_messages enable row level security;
revoke all on public.family_messages from public, anon, authenticated;
grant select, insert on public.family_messages to authenticated;
grant select on public.family_messages to service_role;

create policy "message read" on public.family_messages for select to authenticated
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));
create policy "message write" on public.family_messages for insert to authenticated
  with check (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id));

-- The family export now includes messages and fees.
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
    'lesson_plans', 'progress_reports', 'teacher_assignments', 'observations', 'family_messages']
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
