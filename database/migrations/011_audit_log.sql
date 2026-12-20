-- 011: audit log of changes to learner records.
--
-- Every insert, update and delete on the tables that hold learners' records
-- adds one row here: when, who (the signed-in user, or "server" for changes
-- the Zivora server makes with its service key), which table and record,
-- and what changed. Rows can never be edited or deleted, not even by the
-- server. Guardians can read the entries about their own children;
-- platform admins can read everything; children, teachers and other
-- families cannot read any of it.
--
-- To keep the free-plan database small, an update stores only the columns
-- that changed, and any single value over 2 KB (such as a long tutor
-- transcript) is replaced by a note of its size. family_app_state (the
-- dashboard's record groups, saved every few seconds) logs only which group
-- changed, never its contents.

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,                       -- auth.uid(); null when the server made the change
  actor_kind text not null,         -- 'user', 'server' or 'database'
  table_name text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  record_id text,
  student_id uuid,
  family_id uuid,
  changed_columns text[],
  old_values jsonb,
  new_values jsonb
);
create index audit_log_student_idx on public.audit_log (student_id, at desc);
create index audit_log_family_idx on public.audit_log (family_id, at desc);
create index audit_log_at_idx on public.audit_log (at desc);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from public, anon, authenticated, service_role;
grant select on public.audit_log to authenticated;
grant select on public.audit_log to service_role;

create policy "audit read guardian or admin" on public.audit_log for select to authenticated
  using (public.zivora_is_admin()
         or (student_id is not null and public.zivora_is_guardian_of(student_id)));

-- Append-only, for everyone (the table owner included).
create or replace function public.zivora_audit_log_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'The audit log cannot be changed or deleted';
end $$;
create trigger zivora_audit_log_immutable before update or delete or truncate on public.audit_log
  for each statement execute function public.zivora_audit_log_immutable();

-- Replace any value over 2 KB with a note of its size.
create or replace function public.zivora_audit_trim(j jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(key,
           case when octet_length(value::text) > 2048
                then jsonb_build_object('omitted_bytes', octet_length(value::text))
                else value end), '{}'::jsonb)
  from jsonb_each(j)
$$;

create or replace function public.zivora_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  cols text[];
  uid uuid := auth.uid();
  claims_role text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '');
  kind text;
  sid uuid;
  fid uuid;
begin
  if tg_op = 'UPDATE' then
    select array_agg(key order by key) into cols
      from jsonb_each(n) where o -> key is distinct from value and key <> 'updated_at';
    if cols is null then return null; end if;  -- nothing but the timestamp changed
    o := (select jsonb_object_agg(key, value) from jsonb_each(o) where key = any(cols));
    n := (select jsonb_object_agg(key, value) from jsonb_each(n) where key = any(cols));
  end if;

  if tg_table_name = 'family_app_state' then
    o := case when o is not null then jsonb_build_object('key', r ->> 'key') end;
    n := case when n is not null then jsonb_build_object('key', r ->> 'key') end;
  end if;

  kind := case when uid is not null then 'user'
               when claims_role = 'service_role' or current_setting('role', true) = 'service_role' then 'server'
               else 'database' end;
  sid := case when tg_table_name = 'students' then (r ->> 'id')::uuid else (r ->> 'student_id')::uuid end;
  fid := coalesce((r ->> 'family_id')::uuid,
                  (select s.family_id from public.students s where s.id = sid));

  insert into public.audit_log(actor, actor_kind, table_name, action, record_id, student_id, family_id,
                               changed_columns, old_values, new_values)
  values (uid, kind, tg_table_name, lower(tg_op),
          coalesce(r ->> 'id', r ->> 'key', r ->> 'profile_id'),
          sid, fid, cols, public.zivora_audit_trim(o), public.zivora_audit_trim(n));
  return null;
end $$;
revoke execute on function public.zivora_audit() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'students', 'assessment_records', 'mastery_records', 'learner_reflections',
    'learning_sessions', 'ai_assessments', 'tutor_sessions', 'skill_progress',
    'pathway_versions', 'lesson_plans', 'progress_reports',
    'teacher_assignments', 'learner_logins', 'family_members', 'family_app_state']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('create trigger zivora_audit after insert or update or delete on public.%I
                      for each row execute function public.zivora_audit()', t);
    end if;
  end loop;
end $$;
