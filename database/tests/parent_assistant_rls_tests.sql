-- Tests for 037 (parent assistant usage). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1.
\set QUIET on
insert into auth.users(id) values
 ('a0370000-0000-0000-0000-000000000001'),('a0370000-0000-0000-0000-000000000002'),('a0370000-0000-0000-0000-000000000003'),('a0370000-0000-0000-0000-000000000004'),('a0370000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0370000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0370000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0370000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0370000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0370000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0370000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0370000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0370000-0000-0000-0000-00000000000a','a0370000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0370000-0000-0000-0000-00000000000b','a0370000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50370000-0000-0000-0000-000000000001','f0370000-0000-0000-0000-00000000000a','P1','a0370000-0000-0000-0000-000000000004'),
 ('50370000-0000-0000-0000-000000000002','f0370000-0000-0000-0000-00000000000a','P2','a0370000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0370000-0000-0000-0000-000000000003','50370000-0000-0000-0000-000000000001');

insert into parent_assistant_usage(profile_id,student_id) values ('a0370000-0000-0000-0000-000000000001','50370000-0000-0000-0000-000000000001');
begin; select set_config('request.jwt.claim.sub','a0370000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent reads their own assistant use', (select count(*) from parent_assistant_usage)=1);
select zt_blocked('A parent cannot write assistant use (only the server does)', $q$insert into parent_assistant_usage(profile_id,student_id) values (auth.uid(),'50370000-0000-0000-0000-000000000001')$q$);
select zt_blocked('A parent cannot clear their count', $q$delete from parent_assistant_usage$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0370000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads no one else''s assistant use', (select count(*) from parent_assistant_usage)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0370000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none', (select count(*) from parent_assistant_usage)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from parent_assistant_usage$q$);
rollback;

delete from parent_assistant_usage where student_id::text like '50370000-%';
delete from teacher_assignments where student_id::text like '50370000-%';
delete from students where id::text like '50370000-%';
delete from family_members where family_id::text like 'f0370000-%';
delete from family_groups where id::text like 'f0370000-%';
delete from profiles where id::text like 'a0370000-%';
