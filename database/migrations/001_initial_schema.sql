
-- Zivora Academy: initial multi-family PostgreSQL schema for Supabase.
-- Apply in a NEW Supabase project. Do not apply to the Cherish Foods Odoo database.
create extension if not exists pgcrypto;

create type public.zivora_member_role as enum ('parent','student','teacher','admin');
create type public.zivora_enrolment_status as enum ('pending','active','paused','withdrawn');

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role public.zivora_member_role not null,
  organisation_id uuid references public.organisations(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.family_groups (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete restrict,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.family_members (
  family_id uuid not null references public.family_groups(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  relationship text,
  primary key (family_id, profile_id)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.family_groups(id) on delete restrict,
  profile_id uuid unique references public.profiles(id) on delete set null,
  display_name text not null,
  date_of_birth date,
  learning_notes text,
  created_at timestamptz not null default now()
);

create table public.teacher_assignments (
  teacher_profile_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (teacher_profile_id, student_id)
);

create table public.assessment_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null,
  topic text,
  assessment_type text not null default 'diagnostic',
  score numeric(5,2),
  maximum_score numeric(7,2),
  responses jsonb not null default '{}'::jsonb,
  teacher_notes text,
  assessed_by uuid references public.profiles(id) on delete set null,
  assessed_at timestamptz not null default now()
);

create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null,
  activity_title text not null,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 0 and 1440),
  engagement text,
  understanding text,
  confidence text,
  reflection text,
  completed_at timestamptz not null default now()
);

create table public.learning_pathways (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject text not null,
  pathway jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(student_id, subject)
);

create index assessment_records_student_date_idx on public.assessment_records(student_id, assessed_at desc);
create index learning_sessions_student_date_idx on public.learning_sessions(student_id, completed_at desc);
create index students_family_idx on public.students(family_id);

-- Helper functions: current user's role, organisation and family/student access.
create or replace function public.zivora_is_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

create or replace function public.zivora_is_teacher_of(target_student uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.teacher_assignments ta
    where ta.teacher_profile_id = auth.uid() and ta.student_id = target_student
  );
$$;

create or replace function public.zivora_is_family_member(target_family uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.family_members fm
    where fm.family_id = target_family and fm.profile_id = auth.uid()
  );
$$;

alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.family_groups enable row level security;
alter table public.family_members enable row level security;
alter table public.students enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.assessment_records enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.learning_pathways enable row level security;

-- Profiles: users can read/update their own profile; admins can manage all.
create policy "profile self read" on public.profiles for select using (id = auth.uid() or public.zivora_is_admin());
create policy "profile self update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "admin profile all" on public.profiles for all using (public.zivora_is_admin()) with check (public.zivora_is_admin());

create policy "organisation member read" on public.organisations for select
using (public.zivora_is_admin() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.organisation_id=organisations.id));

create policy "family member read" on public.family_groups for select
using (public.zivora_is_admin() or public.zivora_is_family_member(id) or exists(
  select 1 from public.students s where s.family_id=family_groups.id and public.zivora_is_teacher_of(s.id)
));

create policy "family membership read" on public.family_members for select
using (profile_id=auth.uid() or public.zivora_is_admin() or public.zivora_is_family_member(family_id));

create policy "student family or assigned teacher read" on public.students for select
using (public.zivora_is_admin() or public.zivora_is_family_member(family_id) or public.zivora_is_teacher_of(id));

create policy "student family/admin insert" on public.students for insert
with check (public.zivora_is_admin() or public.zivora_is_family_member(family_id));

create policy "student family/admin update" on public.students for update
using (public.zivora_is_admin() or public.zivora_is_family_member(family_id))
with check (public.zivora_is_admin() or public.zivora_is_family_member(family_id));

create policy "student family/admin delete" on public.students for delete
using (public.zivora_is_admin() or public.zivora_is_family_member(family_id));

create policy "teacher assignment visibility" on public.teacher_assignments for select
using (teacher_profile_id=auth.uid() or public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)));

create policy "assessment access read" on public.assessment_records for select
using (public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)) or public.zivora_is_teacher_of(student_id));

create policy "assessment access insert" on public.assessment_records for insert
with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)));

create policy "assessment access update" on public.assessment_records for update
using (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)))
with check (public.zivora_is_admin() or public.zivora_is_teacher_of(student_id) or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)));

create policy "session access read" on public.learning_sessions for select
using (public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)) or public.zivora_is_teacher_of(student_id));

create policy "session access insert" on public.learning_sessions for insert
with check (public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)) or public.zivora_is_teacher_of(student_id));

create policy "pathway access read" on public.learning_pathways for select
using (public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)) or public.zivora_is_teacher_of(student_id));

create policy "pathway access write" on public.learning_pathways for all
using (public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)) or public.zivora_is_teacher_of(student_id))
with check (public.zivora_is_admin() or public.zivora_is_family_member((select family_id from public.students s where s.id=student_id)) or public.zivora_is_teacher_of(student_id));

-- Important: create profiles, family membership and admin/teacher assignments
-- through a trusted server-side onboarding process, not an open public signup form.
