-- 044: the days an online class's Join button shows (owner: "Show all day",
-- 25 Dec 2026). Nothing existing changes: one new column, empty by default.
--
-- The Quran teacher's times often move, so the Join button no longer depends
-- on a timetable session's time. class_groups.join_days holds the days of the
-- week the class can happen (1 = Monday to 7 = Sunday). On those days each
-- learner in the class sees "Join …" on their Today all day, if the class has
-- its join link (043). No days, no button. Set by an admin, like the link.
alter table public.class_groups add column join_days smallint[] not null default '{}'
  check (join_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[] and cardinality(join_days) <= 7);
