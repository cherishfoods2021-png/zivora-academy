-- 036: teacher development. A teacher keeps their own goals, training log
-- (with hours), reflections and self-assessments; an owner or academic admin
-- (the academic coordinator) adds feedback for a teacher. Activity summaries
-- on the page come from records that already exist, so they need no table.
-- A teacher reads their own entries and the feedback written for them; owner
-- and academic admins read all. Parents and children read none. Who wrote each
-- entry, and when, come from the database. Teachers are never ranked, and no
-- child's results are stored here.

create table public.teacher_development (
  id uuid primary key default gen_random_uuid(),
  teacher_profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('goal', 'training', 'reflection', 'self_assessment', 'feedback')),
  title text not null check (length(trim(title)) between 1 and 160),
  body text check (length(body) <= 4000),
  hours numeric(5, 1) check (hours is null or (hours > 0 and hours <= 200)),
  done_on date,
  status text not null default 'open' check (status in ('open', 'done')),
  author_id uuid references public.profiles(id) on delete set null,
  author_name text check (length(author_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'training' or hours is null)
);
create index teacher_development_teacher_idx on public.teacher_development(teacher_profile_id, created_at desc);

create or replace function public.zivora_development_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    new.author_name := (select p.display_name from public.profiles p where p.id = auth.uid());
    new.created_at := now(); new.updated_at := now();
    if new.kind = 'feedback' then
      if not public.zivora_is_admin() then raise exception 'Only an owner or academic admin writes feedback for a teacher.'; end if;
      if new.teacher_profile_id = auth.uid() then raise exception 'Feedback is written by someone else.'; end if;
      new.status := 'done';
    elsif new.teacher_profile_id is distinct from auth.uid() then
      raise exception 'A teacher writes their own goals, training, reflections and self-assessments.';
    end if;
    if new.done_on is not null and new.done_on > (now() at time zone 'Asia/Karachi')::date + 366 then
      raise exception 'Choose a date within the next year.';
    end if;
  else
    if new.teacher_profile_id is distinct from old.teacher_profile_id or new.kind is distinct from old.kind
       or new.author_id is distinct from old.author_id or new.author_name is distinct from old.author_name
       or new.created_at is distinct from old.created_at then
      raise exception 'Who an entry is for, its kind and who wrote it stay as first written.';
    end if;
    if old.kind = 'feedback' then raise exception 'Feedback stays as written.'; end if;
    if old.author_id is distinct from auth.uid() then raise exception 'Only the teacher who wrote it changes it.'; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.zivora_development_stamp() from public, anon, authenticated;
create trigger zivora_development_stamp before insert or update on public.teacher_development
  for each row execute function public.zivora_development_stamp();

alter table public.teacher_development enable row level security;
revoke all on public.teacher_development from public, anon, authenticated;
grant select on public.teacher_development to authenticated;
grant insert (id, teacher_profile_id, kind, title, body, hours, done_on, status) on public.teacher_development to authenticated;
grant update (title, body, hours, done_on, status) on public.teacher_development to authenticated;
grant select on public.teacher_development to service_role;

create policy "development read" on public.teacher_development for select to authenticated
  using (teacher_profile_id = auth.uid() or public.zivora_is_admin());
create policy "development add" on public.teacher_development for insert to authenticated
  with check ((teacher_profile_id = auth.uid() and public.zivora_is_any_teacher()) or public.zivora_is_admin());
create policy "development change" on public.teacher_development for update to authenticated
  using (teacher_profile_id = auth.uid() or public.zivora_is_admin())
  with check (teacher_profile_id = auth.uid() or public.zivora_is_admin());

create trigger zivora_audit after insert or update or delete on public.teacher_development
  for each row execute function public.zivora_audit();
