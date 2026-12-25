-- 042: Quran progress (owner: "yes add it to zivora", 25 Dec 2026).
-- Nothing existing changes.
--
-- The children learn Quran with an outside teacher over WhatsApp: one class
-- for all of them together (Namaz, duas and the like) and reading classes.
-- Zivora keeps a simple weekly record of it, written by a parent (guardian),
-- the learner's assigned teacher or an admin. It is a family log, not an
-- assessment: it never sets a mastery level, and children don't see it.
--
-- quran_notes: one note per learner, week (starting Monday, Pakistan time)
-- and session: 'together' (the shared class), 'reading' (their reading
-- class) or 'family' (the Friday family recitation at home). What was read
-- or practised, the main mistakes, the next target and a short note. A note
-- can be corrected later; the change log keeps every version, and nothing is
-- deleted.
create table public.quran_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  week_start date not null,
  session text not null check (session in ('together', 'reading', 'family')),
  read_text text check (length(read_text) <= 500),
  mistakes text check (length(mistakes) <= 500),
  next_target text check (length(next_target) <= 300),
  note text check (length(note) <= 500),
  written_by uuid references public.profiles(id) on delete set null,
  written_by_name text check (length(written_by_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, week_start, session),
  check (coalesce(trim(read_text), '') <> '' or coalesce(trim(mistakes), '') <> ''
         or coalesce(trim(next_target), '') <> '' or coalesce(trim(note), '') <> '')
);
create index quran_notes_student_idx on public.quran_notes(student_id, week_start desc);

create or replace function public.zivora_quran_note_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  this_week date := date_trunc('week', (now() at time zone 'Asia/Karachi'))::date;
begin
  if extract(isodow from new.week_start) <> 1 then raise exception 'A Quran week starts on a Monday.'; end if;
  if new.week_start > this_week then raise exception 'Quran notes cannot be written for a future week.'; end if;
  if new.week_start < this_week - 364 then raise exception 'Quran notes can be written for the last year only.'; end if;
  if tg_op = 'UPDATE' and (new.student_id is distinct from old.student_id or new.week_start is distinct from old.week_start
                           or new.session is distinct from old.session or new.created_at is distinct from old.created_at) then
    raise exception 'Change the note, not the learner, week or session.';
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  new.written_by := auth.uid();
  new.written_by_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.zivora_quran_note_stamp() from public, anon, authenticated;
create trigger zivora_quran_note_stamp before insert or update on public.quran_notes
  for each row execute function public.zivora_quran_note_stamp();

-- quran_memorised: surahs and duas a learner has learned by heart, and
-- whether they know the meaning too. One row per learner and name; the name,
-- the meaning tick, the day and a short note can be corrected.
create table public.quran_memorised (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null check (kind in ('surah', 'dua')),
  name text not null check (length(trim(name)) between 1 and 120),
  with_meaning boolean not null default false,
  learned_on date not null default ((now() at time zone 'Asia/Karachi')::date),
  note text check (length(note) <= 300),
  written_by uuid references public.profiles(id) on delete set null,
  written_by_name text check (length(written_by_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index quran_memorised_one_name on public.quran_memorised(student_id, kind, lower(trim(name)));
create index quran_memorised_student_idx on public.quran_memorised(student_id, learned_on desc);

create or replace function public.zivora_quran_memorised_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.learned_on > (now() at time zone 'Asia/Karachi')::date then raise exception 'That day has not come yet.'; end if;
  if tg_op = 'UPDATE' and (new.student_id is distinct from old.student_id or new.kind is distinct from old.kind
                           or new.created_at is distinct from old.created_at) then
    raise exception 'Change the entry, not the learner or whether it is a surah or a dua.';
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  new.name := trim(new.name);
  new.written_by := auth.uid();
  new.written_by_name := (select p.display_name from public.profiles p where p.id = auth.uid());
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.zivora_quran_memorised_stamp() from public, anon, authenticated;
create trigger zivora_quran_memorised_stamp before insert or update on public.quran_memorised
  for each row execute function public.zivora_quran_memorised_stamp();

-- Read and written by the learner's guardians, their assigned teacher and
-- admins. Children's own logins, siblings' logins and other families get nothing.
alter table public.quran_notes enable row level security;
revoke all on public.quran_notes from public, anon, authenticated;
grant select, insert on public.quran_notes to authenticated;
grant update (read_text, mistakes, next_target, note) on public.quran_notes to authenticated;
grant select on public.quran_notes to service_role;

create policy "quran note read" on public.quran_notes for select to authenticated
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "quran note add" on public.quran_notes for insert to authenticated
  with check (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "quran note change" on public.quran_notes for update to authenticated
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin())
  with check (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());

alter table public.quran_memorised enable row level security;
revoke all on public.quran_memorised from public, anon, authenticated;
grant select, insert on public.quran_memorised to authenticated;
grant update (name, with_meaning, learned_on, note) on public.quran_memorised to authenticated;
grant select on public.quran_memorised to service_role;

create policy "quran memorised read" on public.quran_memorised for select to authenticated
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "quran memorised add" on public.quran_memorised for insert to authenticated
  with check (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());
create policy "quran memorised change" on public.quran_memorised for update to authenticated
  using (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin())
  with check (public.zivora_is_guardian_of(student_id) or public.zivora_is_teacher_of(student_id) or public.zivora_is_admin());

create trigger zivora_audit after insert or update or delete on public.quran_notes
  for each row execute function public.zivora_audit();
create trigger zivora_audit after insert or update or delete on public.quran_memorised
  for each row execute function public.zivora_audit();

-- The family export now also includes the Quran notes and what was learned by
-- heart. It keeps every table 041 listed; a table that does not exist yet is skipped.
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
    'teacher_assistant_requests', 'learner_avatars', 'quran_notes', 'quran_memorised']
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
