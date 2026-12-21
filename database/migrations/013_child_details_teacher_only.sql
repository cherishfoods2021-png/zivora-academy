-- 013: child details are changed only by the learner's teacher or an admin.
--
-- Owner decision (21 Dec 2026): parents can see their children's details but
-- not change them, add children, or delete them. 001 let any guardian insert,
-- update and delete their family's students rows directly, including deleting
-- a child together with all of their records.
--
-- Still works: family setup (zivora_onboard_family runs as the database owner),
-- learner logins (the server's service key), and the teacher setting a birth
-- date or optional subjects through the server.

drop policy if exists "student family/admin insert" on public.students;
drop policy if exists "student family/admin update" on public.students;
drop policy if exists "student family/admin delete" on public.students;

create policy "student admin insert" on public.students for insert
  with check (public.zivora_is_admin());

create policy "student teacher or admin update" on public.students for update
  using (public.zivora_is_admin() or public.zivora_is_teacher_of(id))
  with check (public.zivora_is_admin() or public.zivora_is_teacher_of(id));

create policy "student admin delete" on public.students for delete
  using (public.zivora_is_admin());
