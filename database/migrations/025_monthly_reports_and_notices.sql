-- 025: parent portal, part four.
-- 1. Monthly progress reports beside the weekly ones, and a teacher's comment
--    on any report, kept apart from what the AI wrote. The server writes both
--    (service key) after checking who asks; nobody else writes reports.
-- 2. Each parent's notice choices: which kinds of news show in "What's new"
--    on their dashboard, and when they last marked it as seen. In the app
--    only: nothing is emailed. A person reads and changes only their own.
-- Nothing existing changes: the kind check is widened, and the new columns
-- start empty.

alter table public.progress_reports drop constraint if exists progress_reports_kind_check;
alter table public.progress_reports add constraint progress_reports_kind_check
  check (kind in ('weekly', 'monthly', 'termly'));
alter table public.progress_reports
  add column if not exists teacher_comment text check (length(teacher_comment) <= 4000),
  add column if not exists teacher_comment_by uuid references public.profiles(id) on delete set null,
  add column if not exists teacher_comment_at timestamptz;

create table public.notice_settings (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  teacher_messages boolean not null default true,
  new_results boolean not null default true,
  reports boolean not null default true,
  achievements boolean not null default true,
  announcements boolean not null default true,
  fees boolean not null default true,
  last_seen_at timestamptz,
  updated_at timestamptz not null default now()
);
create or replace function public.zivora_touch_notice()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger zivora_touch_notice before update on public.notice_settings
  for each row execute function public.zivora_touch_notice();

alter table public.notice_settings enable row level security;
revoke all on public.notice_settings from public, anon, authenticated;
grant select, insert, update on public.notice_settings to authenticated;
create policy "notice own read" on public.notice_settings for select to authenticated
  using (profile_id = auth.uid());
create policy "notice own add" on public.notice_settings for insert to authenticated
  with check (profile_id = auth.uid());
create policy "notice own change" on public.notice_settings for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
