-- 043: a join link for an online class (owner: "Join button", 25 Dec 2026).
-- Nothing existing changes: one new, empty column.
--
-- class_groups.join_url: the fixed Zoom or Google Meet link a class's teacher
-- uses for every session (for example the Quran teacher's together class).
-- Set by an admin on the admin page, like everything else about a class. A
-- learner's Today shows "Join … class" for that day's sessions of a class
-- they are in, from shortly before the start to the end. Only https links to
-- zoom.us (and its subdomains) or meet.google.com are taken, so a child is
-- never sent anywhere else. Read as the class is read today: admins, the
-- guardians of a learner in the class and its teachers; learners get it only
-- through the server, for their own classes.
create or replace function public.zivora_join_url_ok(url text)
returns boolean language sql immutable set search_path = public as $$
  select url is null or (
    length(url) <= 300
    and url ~ '^https://(([a-z0-9-]+\.)*zoom\.us|meet\.google\.com)/[A-Za-z0-9._~:/?#@!$&''()*+,;=%-]*$'
  )
$$;

alter table public.class_groups add column join_url text check (public.zivora_join_url_ok(join_url));
