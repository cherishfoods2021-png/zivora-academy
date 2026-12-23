-- 031: learner projects and portfolio (learner portal part three, owner's
-- "all in order and make them live", 23 Dec 2026). Nothing existing changes.
--
-- 1. learner_projects: a child saves their own work in their learning space:
--    a science project, a story, artwork described in words, a coding
--    project, a presentation, research, a practical life challenge. Text and
--    an optional https link only (no file uploads yet). The child can mark
--    their best work for My portfolio, and put a project away; nothing is
--    deleted. Written only by the child's own login. Read by the child, their
--    guardians, their assigned teacher and an admin.
-- 2. project_comments: the learner's assigned teacher (or an admin) comments
--    on a project. Kept as written. Read by the same people. Children never
--    write comments, so there is no messaging between a child and an adult.
-- Who wrote what, and when, comes from the database, not the browser.

create table public.learner_projects (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null default 'other' check (kind in ('science', 'writing', 'art', 'coding', 'presentation', 'research', 'life', 'other')),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null default '' check (length(body) <= 10000),
  link text check (link is null or (length(link) <= 500 and link ~ '^https://[^\s<>"]+$')),
  in_portfolio boolean not null default false,
  archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learner_projects_student_idx on public.learner_projects(student_id, updated_at desc);

create table public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.learner_projects(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 2000),
  author_id uuid references public.profiles(id) on delete set null,
  author_name text check (length(author_name) <= 120),
  created_at timestamptz not null default now()
);
create index project_comments_project_idx on public.project_comments(project_id, created_at);

create or replace function public.zivora_project_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now(); new.updated_at := now();
  else
    -- created_by may only become empty, when the child's login is removed
    -- (on delete set null); the project and its learner stay.
    if new.student_id is distinct from old.student_id or (new.created_by is distinct from old.created_by and new.created_by is not null)
       or new.created_at is distinct from old.created_at then
      raise exception 'A project stays with the learner who made it.';
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.zivora_project_stamp() from public, anon, authenticated;
create trigger zivora_project_stamp before insert or update on public.learner_projects
  for each row execute function public.zivora_project_stamp();

create or replace function public.zivora_project_comment_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.student_id := (select p.student_id from learner_projects p where p.id = new.project_id);
  new.author_id := auth.uid();
  new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.created_at := now();
  return new;
end $$;
revoke execute on function public.zivora_project_comment_stamp() from public, anon, authenticated;
create trigger zivora_project_comment_stamp before insert on public.project_comments
  for each row execute function public.zivora_project_comment_stamp();

alter table public.learner_projects enable row level security;
alter table public.project_comments enable row level security;
revoke all on public.learner_projects, public.project_comments from public, anon, authenticated;
grant select, insert on public.learner_projects, public.project_comments to authenticated;
grant update (kind, title, body, link, in_portfolio, archived) on public.learner_projects to authenticated;
grant select on public.learner_projects, public.project_comments to service_role;

create policy "project read" on public.learner_projects for select to authenticated
  using (public.zivora_is_student_self(student_id) or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "project add" on public.learner_projects for insert to authenticated
  with check (public.zivora_is_student_self(student_id));
create policy "project change" on public.learner_projects for update to authenticated
  using (public.zivora_is_student_self(student_id))
  with check (public.zivora_is_student_self(student_id));
create policy "project comment read" on public.project_comments for select to authenticated
  using (public.zivora_is_student_self(student_id) or public.zivora_is_guardian_of(student_id)
         or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "project comment add" on public.project_comments for insert to authenticated
  with check (exists (select 1 from public.learner_projects p where p.id = project_id
                      and (public.zivora_is_teacher_of(p.student_id) or public.zivora_is_admin())));

do $$
declare t text;
begin
  foreach t in array array['learner_projects', 'project_comments'] loop
    execute format('create trigger zivora_audit after insert or update or delete on public.%I
                    for each row execute function public.zivora_audit()', t);
  end loop;
end $$;

-- The family export now includes projects and their comments (and keeps the
-- resource shares and teacher meetings of 029 and 030; tables not created yet
-- are skipped).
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
    'learner_projects', 'project_comments']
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
