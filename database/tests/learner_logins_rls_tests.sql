-- Tests for 005 (learner logins). Runs after rls_tests.sql and
-- records_rls_tests.sql on the same test database and reuses their seed:
-- Family A = Parent A, Child A1 (already linked), A2 (no login yet);
-- Family B = Parent B, B1. Prints PASS/FAIL.
\set QUIET on
insert into auth.users(id) values ('a3000000-0000-0000-0000-000000000003'),('a4000000-0000-0000-0000-000000000004');

-- Nobody signed in to the app can link a login: only the server can.
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A parent cannot call the server-only link function directly',
  $q$select public.zivora_link_learner_login('5a200000-0000-0000-0000-000000000002','a3000000-0000-0000-0000-000000000003','a2kid','a1000000-0000-0000-0000-000000000001')$q$);
select zt_blocked('A parent cannot write a login row directly',
  $q$insert into learner_logins(student_id,profile_id,username) values ('5a200000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001','sneaky')$q$);
rollback;
begin; set local role anon;
select zt_blocked('A signed-out visitor cannot call the link function',
  $q$select public.zivora_link_learner_login('5a200000-0000-0000-0000-000000000002','a3000000-0000-0000-0000-000000000003','a2kid','a1000000-0000-0000-0000-000000000001')$q$);
rollback;

-- The server (service_role) links A2's new login.
set role service_role;
select public.zivora_link_learner_login('5a200000-0000-0000-0000-000000000002','a3000000-0000-0000-0000-000000000003','a2kid','a1000000-0000-0000-0000-000000000001');
reset role;
select zt('Linking makes a student profile, a student (not guardian) membership and sets the learner''s login',
  (select role from profiles where id='a3000000-0000-0000-0000-000000000003')='student'
  and (select member_role from family_members where profile_id='a3000000-0000-0000-0000-000000000003')='student'
  and (select profile_id from students where id='5a200000-0000-0000-0000-000000000002')='a3000000-0000-0000-0000-000000000003'
  and (select username from learner_logins where student_id='5a200000-0000-0000-0000-000000000002')='a2kid');
select zt_blocked('A learner cannot get a second login',
  $q$select public.zivora_link_learner_login('5a200000-0000-0000-0000-000000000002','a4000000-0000-0000-0000-000000000004','a2again','a1000000-0000-0000-0000-000000000001')$q$);
select zt_blocked('A parent from another family cannot be named as the creator',
  $q$select public.zivora_link_learner_login('5a200000-0000-0000-0000-000000000002','a4000000-0000-0000-0000-000000000004','a2b','b1000000-0000-0000-0000-000000000001')$q$);
select zt_blocked('Parent B cannot link a login to a Family A child (not their family)',
  $q$select public.zivora_link_learner_login('5a100000-0000-0000-0000-000000000001','a4000000-0000-0000-0000-000000000004','a1b','b1000000-0000-0000-0000-000000000001')$q$);
select zt_blocked('Usernames must be simple (lowercase letters, numbers, dots, dashes)',
  $q$insert into learner_logins(student_id,profile_id,username) values ('5b100000-0000-0000-0000-000000000001','b1000000-0000-0000-0000-000000000001','Bad Name!')$q$);
select zt('A failed link leaves nothing half-made', not exists(select 1 from profiles where id='a4000000-0000-0000-0000-000000000004'));

-- The new learner, signed in
begin; select set_config('request.jwt.claim.sub','a3000000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('New learner sees only themselves among the learners', (select count(*) from students)=1 and (select id from students)='5a200000-0000-0000-0000-000000000002');
select zt('New learner reads only their own assessments, mastery and reflections',
  (select count(*) from assessment_records where student_id<>'5a200000-0000-0000-0000-000000000002')=0
  and (select count(*) from mastery_records where student_id<>'5a200000-0000-0000-0000-000000000002')=0
  and (select count(*) from learner_reflections where student_id<>'5a200000-0000-0000-0000-000000000002')=0
  and (select count(*) from learner_reflections)=1);
select zt('New learner cannot read the family''s shared dashboard records', (select count(*) from family_app_state)=0);
select zt('New learner sees only their own username', (select count(*) from learner_logins)=1 and (select username from learner_logins)='a2kid');
insert into learner_reflections(student_id,client_ref,reflected_on,learned,feeling) values ('5a200000-0000-0000-0000-000000000002','9','2026-12-20','my words','🙂 Getting there');
select zt('New learner can add a reflection, saved as theirs', (select recorded_by from learner_reflections where learned='my words')='a3000000-0000-0000-0000-000000000003');
select zt_blocked('New learner cannot add a reflection for their sibling', $q$insert into learner_reflections(student_id,learned) values ('5a100000-0000-0000-0000-000000000001','x')$q$);
select zt_blocked('New learner cannot rename themselves to a parent role', $q$update profiles set role='parent' where id=auth.uid()$q$);
select zt_blocked('New learner cannot make themselves a guardian', $q$update family_members set member_role='guardian' where profile_id=auth.uid()$q$);
select zt_blocked('New learner cannot use the onboarding function to get a family', $q$select 1 where public.zivora_onboard_family('[]'::jsonb) is not null$q$);
rollback;

-- Parents
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A sees the usernames of their children', (select count(*) from learner_logins)=1);
select zt('Parent A still reads both children''s reflections', (select count(*) from learner_reflections)=2);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B sees no Family A usernames', (select count(*) from learner_logins)=0);
rollback;

-- Removing the sign-in account removes the login, keeps the learner and their records.
delete from auth.users where id='a3000000-0000-0000-0000-000000000003';
select zt('Removing a login keeps the learner and their records, and frees them for a new login',
  exists(select 1 from students where id='5a200000-0000-0000-0000-000000000002' and profile_id is null)
  and not exists(select 1 from learner_logins where student_id='5a200000-0000-0000-0000-000000000002')
  and not exists(select 1 from family_members where profile_id='a3000000-0000-0000-0000-000000000003')
  and exists(select 1 from mastery_records where student_id='5a200000-0000-0000-0000-000000000002'));
