-- 037: the AI assistant for parents (owner: "do these all", 23 Dec 2026).
-- Nothing existing changes.
--
-- parent_assistant_usage: one row per question a parent asks the assistant
-- about one of their own children: who asked, about which child, when, and
-- the AI's token use. It keeps no question or answer text. The server writes
-- it (and counts today's rows for the daily limit). The parent reads their own
-- rows, admins read all. The assistant itself reads only what the parent may
-- already read, as the parent, under the database's rules.
create table public.parent_assistant_usage (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  student_id uuid not null references public.students(id) on delete cascade,
  asked_at timestamptz not null default now(),
  ai_model text check (length(ai_model) <= 100),
  usage jsonb not null default '{}'::jsonb check (pg_column_size(usage) <= 2000)
);
create index parent_assistant_usage_profile_idx on public.parent_assistant_usage(profile_id, asked_at desc);

alter table public.parent_assistant_usage enable row level security;
revoke all on public.parent_assistant_usage from public, anon, authenticated;
grant select on public.parent_assistant_usage to authenticated;
grant select, insert on public.parent_assistant_usage to service_role;
create policy "assistant usage read" on public.parent_assistant_usage for select to authenticated
  using (profile_id = auth.uid() or public.zivora_is_admin());
