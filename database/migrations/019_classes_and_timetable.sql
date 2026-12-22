-- 019: classes and timetables (owner decision 22 Dec 2026, admin portal part two).
-- The academy admin groups learners into classes, gives each class weekly
-- timetable slots (subject, day, time, length, teacher), and keeps the
-- academic calendar: terms and holidays. Nothing existing changes.
--
-- Who reads what:
--   admin       everything, and is the only one who can change anything here
--   teacher     the classes they teach a slot in, those slots, and the class
--               members who are their own learners
--   guardian    the classes their children are in, those classes' slots, and
--               only their own children's membership (never other families')
--   everyone signed in: terms and holidays
create table public.class_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  notes text check (length(notes) <= 500),
  created_at timestamptz not null default now()
);

create table public.class_group_members (
  group_id uuid not null references public.class_groups(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, student_id)
);

create table public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.class_groups(id) on delete cascade,
  subject text not null check (length(trim(subject)) between 1 and 60),
  weekday int not null check (weekday between 1 and 7),          -- 1 = Monday
  starts_at time not null,
  minutes int not null check (minutes between 5 and 240),
  teacher_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index timetable_slots_group_idx on public.timetable_slots(group_id, weekday, starts_at);

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on)
);

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on)
);

-- Membership checks run as the database owner so policies can look across tables.
create or replace function public.zivora_group_has_child_of_guardian(target_group uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.class_group_members m
                where m.group_id = target_group and public.zivora_is_guardian_of(m.student_id));
$$;
create or replace function public.zivora_teaches_group(target_group uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.timetable_slots t
                where t.group_id = target_group and t.teacher_profile_id = auth.uid());
$$;
revoke execute on function public.zivora_group_has_child_of_guardian(uuid), public.zivora_teaches_group(uuid) from anon;

alter table public.class_groups enable row level security;
alter table public.class_group_members enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.academic_terms enable row level security;
alter table public.holidays enable row level security;

create policy "class admin all" on public.class_groups for all
  using (public.zivora_is_admin()) with check (public.zivora_is_admin());
create policy "class read" on public.class_groups for select
  using (public.zivora_group_has_child_of_guardian(id) or public.zivora_teaches_group(id));

create policy "class member admin all" on public.class_group_members for all
  using (public.zivora_is_admin()) with check (public.zivora_is_admin());
create policy "class member read own" on public.class_group_members for select
  using (public.zivora_is_guardian_of(student_id)
         or (public.zivora_teaches_group(group_id) and public.zivora_is_teacher_of(student_id)));

create policy "slot admin all" on public.timetable_slots for all
  using (public.zivora_is_admin()) with check (public.zivora_is_admin());
create policy "slot read" on public.timetable_slots for select
  using (teacher_profile_id = auth.uid() or public.zivora_group_has_child_of_guardian(group_id));

create policy "term admin all" on public.academic_terms for all
  using (public.zivora_is_admin()) with check (public.zivora_is_admin());
create policy "term read" on public.academic_terms for select to authenticated using (true);

create policy "holiday admin all" on public.holidays for all
  using (public.zivora_is_admin()) with check (public.zivora_is_admin());
create policy "holiday read" on public.holidays for select to authenticated using (true);
