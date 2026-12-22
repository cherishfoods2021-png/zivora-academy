-- 020: announcements (admin portal part two, item 4).
-- The academy admin posts short notices to families, to teachers, or to
-- everyone. They show inside the app (parent dashboard, teacher page); no
-- email or message is sent. Children don't see them. Nothing existing changes.
--
-- Who reads what:
--   admin      everything, and is the only one who can add, change or remove
--   guardian   notices for families or everyone that haven't expired
--   teacher    notices for teachers or everyone that haven't expired
--              (a teacher is a teacher login, or anyone linked to a learner
--              or a timetable session as their teacher)
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 2000),
  audience text not null check (audience in ('families', 'teachers', 'everyone')),
  show_until date,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index announcements_created_idx on public.announcements(created_at desc);

-- These run as the database owner so the read policy can look across tables.
create or replace function public.zivora_is_any_guardian()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.family_members
                where profile_id = auth.uid() and member_role = 'guardian');
$$;
create or replace function public.zivora_is_any_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'teacher')
      or exists(select 1 from public.teacher_assignments where teacher_profile_id = auth.uid())
      or exists(select 1 from public.timetable_slots where teacher_profile_id = auth.uid());
$$;
revoke execute on function public.zivora_is_any_guardian(), public.zivora_is_any_teacher() from anon;

alter table public.announcements enable row level security;

create policy "announcement admin all" on public.announcements for all
  using (public.zivora_is_admin()) with check (public.zivora_is_admin());
create policy "announcement read" on public.announcements for select to authenticated
  using ((show_until is null or show_until >= (now() at time zone 'Asia/Karachi')::date)
         and ((audience in ('families', 'everyone') and public.zivora_is_any_guardian())
              or (audience in ('teachers', 'everyone') and public.zivora_is_any_teacher())));
