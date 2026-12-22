-- Tests for 018 (the admin no longer reads tutor conversations). Own seed:
-- earlier test files delete Family A.
\set QUIET on
insert into auth.users(id) values
 ('ad800000-0000-0000-0000-000000000001'),('a8100000-0000-0000-0000-000000000001'),('c8100000-0000-0000-0000-000000000001');
insert into profiles(id,display_name,role,organisation_id) values
 ('ad800000-0000-0000-0000-000000000001','Admin 18','admin','00000000-0000-0000-0000-0000000000aa'),
 ('a8100000-0000-0000-0000-000000000001','Parent 18','parent','00000000-0000-0000-0000-0000000000aa'),
 ('c8100000-0000-0000-0000-000000000001','Teacher 18','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values ('f8000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family 18');
insert into family_members(family_id,profile_id,relationship,member_role) values ('f8000000-0000-0000-0000-000000000000','a8100000-0000-0000-0000-000000000001','parent','guardian');
insert into students(id,family_id,display_name) values
 ('58100000-0000-0000-0000-000000000001','f8000000-0000-0000-0000-000000000000','T1'),
 ('58200000-0000-0000-0000-000000000002','f8000000-0000-0000-0000-000000000000','T2');
insert into teacher_assignments values ('c8100000-0000-0000-0000-000000000001','58100000-0000-0000-0000-000000000001');
insert into tutor_sessions(student_id,subject,transcript) values
 ('58100000-0000-0000-0000-000000000001','maths','[{"role":"user","text":"my secret words"}]'),
 ('58200000-0000-0000-0000-000000000002','maths','[{"role":"user","text":"other words"}]');
insert into assessment_records(student_id,subject) values ('58100000-0000-0000-0000-000000000001','maths');

begin; select set_config('request.jwt.claim.sub','ad800000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The admin cannot read tutor conversations', (select count(*) from tutor_sessions where student_id in ('58100000-0000-0000-0000-000000000001','58200000-0000-0000-0000-000000000002'))=0);
select zt('The admin reads no tutor session entries in the audit log', (select count(*) from audit_log where table_name='tutor_sessions')=0);
select zt('The admin still reads other audit entries', (select count(*) from audit_log where table_name='assessment_records' and student_id='58100000-0000-0000-0000-000000000001')>=1);
select zt('The admin still reads assessment records', (select count(*) from assessment_records where student_id='58100000-0000-0000-0000-000000000001')=1);
rollback;
begin;
insert into teacher_assignments values ('ad800000-0000-0000-0000-000000000001','58200000-0000-0000-0000-000000000002');
select set_config('request.jwt.claim.sub','ad800000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('An admin who teaches a learner reads that learner''s sessions only', (select count(*) from tutor_sessions where student_id in ('58100000-0000-0000-0000-000000000001','58200000-0000-0000-0000-000000000002'))=1);
rollback;
begin; select set_config('request.jwt.claim.sub','a8100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent still reads their children''s tutor sessions', (select count(*) from tutor_sessions where student_id in ('58100000-0000-0000-0000-000000000001','58200000-0000-0000-0000-000000000002'))=2);
select zt('A parent still reads tutor session entries about their children in the audit log', (select count(*) from audit_log where table_name='tutor_sessions' and family_id='f8000000-0000-0000-0000-000000000000')=2);
rollback;
begin; select set_config('request.jwt.claim.sub','c8100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A teacher still reads their own learner''s sessions, not others', (select count(*) from tutor_sessions where student_id in ('58100000-0000-0000-0000-000000000001','58200000-0000-0000-0000-000000000002'))=1);
rollback;
