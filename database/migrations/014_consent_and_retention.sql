-- 014: consent records, and the owner's tools for export, deletion and
-- retention (docs/DATA_PROTECTION.md, approved by the owner 21 Dec 2026).
--
-- 1. consents: one row each time a guardian agrees to a version of the
--    privacy notice. Guardians add and read their own family's rows; nobody
--    edits or deletes them (they go only when the whole family is deleted).
-- 2. family_groups.left_at: set by the platform owner when a family leaves.
-- 3. Owner-only functions (not callable by parents, teachers, children or the
--    server's API key), run from the SQL editor or scripts/:
--      zivora_export_family(family)   everything Zivora holds about a family, as JSON
--      zivora_delete_family(family)   deletes the family, its children, all their
--                                     records, sign-ins and audit entries
--      zivora_purge_expired(apply)    retention: families that left over 12 months
--                                     ago, and audit entries over 3 years old.
--                                     Without apply => true it only counts.

-- ---------------------------------------------------------------- consents
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.family_groups(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  wording_version text not null check (length(wording_version) between 1 and 40),
  agreed_at timestamptz not null default now(),
  unique (family_id, profile_id, wording_version)
);
alter table public.consents enable row level security;
revoke all on public.consents from public, anon, authenticated, service_role;
grant select, insert on public.consents to authenticated;
grant select on public.consents to service_role;

create policy "consent guardian read" on public.consents for select to authenticated
  using (public.zivora_is_family_member(family_id) or public.zivora_is_admin());
create policy "consent guardian adds own" on public.consents for insert to authenticated
  with check (profile_id = auth.uid() and public.zivora_is_family_member(family_id));

-- The time of agreement is always the database's clock, never the browser's.
create or replace function public.zivora_consent_time()
returns trigger language plpgsql as $$
begin new.agreed_at := now(); return new; end $$;
create trigger zivora_consent_time before insert on public.consents
  for each row execute function public.zivora_consent_time();

create trigger zivora_audit after insert or update or delete on public.consents
  for each row execute function public.zivora_audit();

-- ------------------------------------------------------------ left_at
alter table public.family_groups add column if not exists left_at timestamptz;

-- ------------------------------------------- audit log: owner-only purge
-- The log stays append-only. The only exception is a purge run inside the
-- owner-only functions below, which set zivora.purging for their own
-- transaction. Nobody else has delete rights on audit_log at all.
create or replace function public.zivora_audit_log_immutable()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('zivora.purging', true) = 'on' then
    return null;
  end if;
  raise exception 'The audit log cannot be changed or deleted';
end $$;

-- ------------------------------------------------------------ export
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
    'audit_log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]') from audit_log l
                  where l.family_id = target_family or l.student_id = any(sids)));
  foreach t in array array[
    'assessment_records', 'learning_sessions', 'learning_pathways', 'mastery_records', 'learner_reflections',
    'learner_logins', 'ai_assessments', 'tutor_sessions', 'skill_progress', 'pathway_versions',
    'lesson_plans', 'progress_reports', 'teacher_assignments']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x where x.student_id = any($1)', t)
        into rows using sids;
      out := out || jsonb_build_object(t, rows);
    end if;
  end loop;
  return out;
end $$;

-- ------------------------------------------------------------ delete
create or replace function public.zivora_delete_family(target_family uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  sids uuid[];
  child_accounts uuid[];
  adult_accounts uuid[];
  n_students int;
  n_accounts int := 0;
  n_audit int;
begin
  if not exists (select 1 from family_groups where id = target_family) then
    raise exception 'No family with id %', target_family;
  end if;
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(profile_id) filter (where profile_id is not null), '{}')
    into sids, child_accounts from students where family_id = target_family;
  select coalesce(array_agg(ll.profile_id), '{}') into child_accounts
    from (select unnest(child_accounts) as profile_id
          union select profile_id from learner_logins where student_id = any(sids)) ll;
  -- Adults' accounts go too, unless they belong to another family, teach a
  -- learner outside this family, or are platform admins.
  select coalesce(array_agg(fm.profile_id), '{}') into adult_accounts
    from family_members fm join profiles p on p.id = fm.profile_id
    where fm.family_id = target_family and not (fm.profile_id = any(child_accounts))
      and p.role <> 'admin'
      and not exists (select 1 from family_members o where o.profile_id = fm.profile_id and o.family_id <> target_family)
      and not exists (select 1 from teacher_assignments ta where ta.teacher_profile_id = fm.profile_id
                      and not (ta.student_id = any(sids)));

  delete from students where id = any(sids);               -- every learner record cascades
  get diagnostics n_students = row_count;
  delete from family_groups where id = target_family;      -- members, consents, dashboard records cascade
  delete from auth.users where id = any(child_accounts || adult_accounts);
  get diagnostics n_accounts = row_count;

  perform set_config('zivora.purging', 'on', true);
  delete from audit_log where family_id = target_family or student_id = any(sids)
    or (table_name in ('family_members', 'learner_logins', 'consents') and record_id = any(
         select x::text from unnest(child_accounts || adult_accounts) x));
  get diagnostics n_audit = row_count;
  perform set_config('zivora.purging', 'off', true);

  return jsonb_build_object('family', target_family, 'students_deleted', n_students,
                            'accounts_deleted', n_accounts, 'audit_entries_deleted', n_audit,
                            'note', 'Backups that still hold this family expire within 30 days.');
end $$;

-- ------------------------------------------------------------ retention
create or replace function public.zivora_purge_expired(apply boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  fams uuid[];
  f uuid;
  n_audit int;
  results jsonb := '[]';
begin
  select coalesce(array_agg(id), '{}') into fams from family_groups
    where left_at is not null and left_at < now() - interval '12 months';
  select count(*) into n_audit from audit_log where at < now() - interval '3 years';
  if not apply then
    return jsonb_build_object('dry_run', true, 'families_to_delete', to_jsonb(fams),
                              'audit_entries_to_delete', n_audit);
  end if;
  foreach f in array fams loop
    results := results || jsonb_build_array(public.zivora_delete_family(f));
  end loop;
  perform set_config('zivora.purging', 'on', true);
  delete from audit_log where at < now() - interval '3 years';
  get diagnostics n_audit = row_count;
  perform set_config('zivora.purging', 'off', true);
  return jsonb_build_object('dry_run', false, 'families_deleted', results, 'audit_entries_deleted', n_audit);
end $$;

revoke execute on function public.zivora_export_family(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.zivora_delete_family(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.zivora_purge_expired(boolean) from public, anon, authenticated, service_role;
