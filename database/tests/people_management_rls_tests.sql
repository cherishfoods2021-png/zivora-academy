-- Tests for 017 (people management: enrolment status, teacher links).
-- Uses its own seed (earlier test files delete Family A), including an admin
-- account that belongs to no family.
\set QUIET on
insert into auth.users(id) values
 ('ad700000-0000-0000-0000-000000000001'),('a7100000-0000-0000-0000-000000000001'),
 ('a7200000-0000-0000-0000-000000000002'),('c7100000-0000-0000-0000-000000000001');
insert into profiles(id,display_name,role,organisation_id) values
 ('ad700000-0000-0000-0000-000000000001','Admin 17','admin','00000000-0000-0000-0000-0000000000aa'),
 ('a7100000-0000-0000-0000-000000000001','Parent 17','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a7200000-0000-0000-0000-000000000002','Child 17','student','00000000-0000-0000-0000-0000000000aa'),
 ('c7100000-0000-0000-0000-000000000001','Teacher 17','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values ('f7000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family 17');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f7000000-0000-0000-0000-000000000000','a7100000-0000-0000-0000-000000000001','parent','guardian'),
 ('f7000000-0000-0000-0000-000000000000','a7200000-0000-0000-0000-000000000002','child','student');
insert into students(id,family_id,profile_id,display_name) values
 ('57100000-0000-0000-0000-000000000001','f7000000-0000-0000-0000-000000000000','a7200000-0000-0000-0000-000000000002','S1'),
 ('57200000-0000-0000-0000-000000000002','f7000000-0000-0000-0000-000000000000',null,'S2');
insert into teacher_assignments values ('c7100000-0000-0000-0000-000000000001','57100000-0000-0000-0000-000000000001');
insert into assessment_records(student_id,subject) values ('57200000-0000-0000-0000-000000000002','maths');

begin; select set_config('request.jwt.claim.sub','ad700000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Every learner starts active', (select count(*) from students where enrolment_status <> 'active') = 0);
update students set enrolment_status='withdrawn' where id='57200000-0000-0000-0000-000000000002';
select zt('The admin archives a learner', (select enrolment_status::text from students where id='57200000-0000-0000-0000-000000000002')='withdrawn');
select zt('Archiving records when it happened', (select status_changed_at is not null from students where id='57200000-0000-0000-0000-000000000002'));
select zt('Archiving keeps the learner''s records', (select count(*) from assessment_records where student_id='57200000-0000-0000-0000-000000000002')=1);
insert into teacher_assignments values ('c7100000-0000-0000-0000-000000000001','57200000-0000-0000-0000-000000000002');
select zt('The admin links a teacher to a learner', (select count(*) from teacher_assignments where student_id='57200000-0000-0000-0000-000000000002')=1);
delete from teacher_assignments where teacher_profile_id='c7100000-0000-0000-0000-000000000001' and student_id='57200000-0000-0000-0000-000000000002';
select zt('The admin removes a teacher link', (select count(*) from teacher_assignments where student_id='57200000-0000-0000-0000-000000000002')=0);
select zt_blocked('The admin cannot make a child''s login a teacher', $q$insert into teacher_assignments values ('a7200000-0000-0000-0000-000000000002','57200000-0000-0000-0000-000000000002')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a7100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A parent cannot archive their child', $q$update students set enrolment_status='withdrawn' where id='57200000-0000-0000-0000-000000000002'$q$);
select zt_blocked('A parent cannot link a teacher', $q$insert into teacher_assignments values ('c7100000-0000-0000-0000-000000000001','57200000-0000-0000-0000-000000000002')$q$);
select zt_blocked('A parent cannot remove their child''s teacher', $q$delete from teacher_assignments where student_id='57100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c7100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A teacher cannot archive their learner', $q$update students set enrolment_status='withdrawn' where id='57100000-0000-0000-0000-000000000001'$q$);
update students set date_of_birth='2016-05-01' where id='57100000-0000-0000-0000-000000000001';
select zt('A teacher can still set their learner''s birth date', (select date_of_birth from students where id='57100000-0000-0000-0000-000000000001')='2016-05-01');
select zt_blocked('A teacher cannot link themselves to another learner', $q$insert into teacher_assignments values ('c7100000-0000-0000-0000-000000000001','57200000-0000-0000-0000-000000000002')$q$);
select zt_blocked('A teacher cannot remove their own link', $q$delete from teacher_assignments where teacher_profile_id='c7100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a7200000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt_blocked('A child cannot archive themselves', $q$update students set enrolment_status='withdrawn' where id='57100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone not signed in cannot link a teacher', $q$insert into teacher_assignments values ('c7100000-0000-0000-0000-000000000001','57200000-0000-0000-0000-000000000002')$q$);
rollback;
