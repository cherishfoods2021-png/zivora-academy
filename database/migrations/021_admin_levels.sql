-- 021: admin levels (admin portal part two, item 5).
-- Every admin login now has a level:
--   owner      everything, and the only level that adds admins or changes levels
--   academic   everything on the admin page except admin logins (and, later, fees)
--   finance    fees only (built next); reads no child's records
-- zivora_is_admin(), which every academy-wide policy uses, is now true for
-- owner and academic admins only, so a finance admin reads no learner data.
-- One academy per admin: each admin keeps the one organisation_id on their
-- profile (the academy has one organisation today; scoping every policy by
-- organisation waits until a second academy joins).
-- Levels, like roles, are set only by the server (002 lets a signed-in user
-- change nothing on their profile but display_name).
alter table public.profiles add column admin_level text
  check (admin_level in ('owner', 'academic', 'finance'));
update public.profiles set admin_level = 'owner' where role = 'admin' and admin_level is null;
alter table public.profiles add constraint profiles_admin_level_only_for_admins
  check (admin_level is null or role = 'admin');

-- An admin profile made without a level (an older script, a test) gets the
-- academic level, never owner; leaving the admin role clears the level.
create or replace function public.zivora_admin_level_default()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.role = 'admin' and new.admin_level is null then new.admin_level := 'academic'; end if;
  if new.role <> 'admin' then new.admin_level := null; end if;
  return new;
end $$;
create trigger zivora_admin_level_default before insert or update of role, admin_level on public.profiles
  for each row execute function public.zivora_admin_level_default();

create or replace function public.zivora_is_admin()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.profiles p
                where p.id = auth.uid() and p.role = 'admin' and p.admin_level in ('owner', 'academic'));
$$;

create or replace function public.zivora_admin_level()
returns text language sql stable security definer set search_path = public
as $$
  select p.admin_level from public.profiles p where p.id = auth.uid() and p.role = 'admin';
$$;
revoke execute on function public.zivora_admin_level() from anon;

-- Keep at least one owner: the server refuses too, this is the backstop.
create or replace function public.zivora_keep_an_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'DELETE' and old.admin_level = 'owner')
     or (tg_op = 'UPDATE' and old.admin_level = 'owner' and new.admin_level is distinct from 'owner') then
    if not exists(select 1 from public.profiles where admin_level = 'owner' and id <> old.id) then
      raise exception 'The academy needs at least one owner admin.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger zivora_keep_an_owner before update of role, admin_level or delete on public.profiles
  for each row execute function public.zivora_keep_an_owner();
