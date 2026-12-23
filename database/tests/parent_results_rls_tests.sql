-- Tests for 023 (parents read teacher-approved results but do not change
-- them). Own seed: earlier test files delete Family A.
-- Family P = Parent P (…01), learner P1 (signed in as …02) and P2;
-- Teacher T (…03) teaches P1; Family Q = Parent Q (…04).
\set QUIET on
insert into auth.users(id) values
 ('a0230000-0000-0000-0000-000000000001'),('a0230000-0000-0000-0000-000000000002'),
 ('a0230000-0000-0000-0000-000000000003'),('a0230000-0000-0000-0000-000000000004');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0230000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0230000-0000-0000-0000-000000000002','Learner P1','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0230000-0000-0000-0000-000000000003','Teacher T','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0230000-0000-0000-0000-000000000004','Parent Q','parent','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0230000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0230000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0230000-0000-0000-0000-00000000000a','a0230000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0230000-0000-0000-0000-00000000000b','a0230000-0000-0000-0000-000000000004','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50230000-0000-0000-0000-000000000001','f0230000-0000-0000-0000-00000000000a','P1','a0230000-0000-0000-0000-000000000002'),
 ('50230000-0000-0000-0000-000000000002','f0230000-0000-0000-0000-00000000000a','P2',null);
insert into teacher_assignments values ('a0230000-0000-0000-0000-000000000003','50230000-0000-0000-0000-000000000001');
insert into ai_assessments(id,student_id,subject,start_level,current_level,items,status) values
 ('ad023000-0000-0000-0000-000000000001','50230000-0000-0000-0000-000000000001','English','B','B','[]','approved');
insert into assessment_records(id,student_id,subject,ai_assessment_id,score) values
 ('e0230000-0000-0000-0000-000000000001','50230000-0000-0000-0000-000000000001','English','ad023000-0000-0000-0000-000000000001',70);
insert into assessment_records(id,student_id,subject,client_ref) values
 ('e0230000-0000-0000-0000-000000000002','50230000-0000-0000-0000-000000000002','Science','parent-note-1');

begin; select set_config('request.jwt.claim.sub','a0230000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent P still reads the teacher-approved result', (select score from assessment_records where id='e0230000-0000-0000-0000-000000000001')=70);
select zt_blocked('Parent P cannot change a teacher-approved result', $q$update assessment_records set score=100 where id='e0230000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Parent P cannot delete a teacher-approved result', $q$delete from assessment_records where id='e0230000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Parent P cannot unlink a result from its check-in', $q$update assessment_records set ai_assessment_id=null where id='e0230000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Parent P cannot add a record that claims to come from a check-in', $q$insert into assessment_records(student_id,subject,ai_assessment_id) values ('50230000-0000-0000-0000-000000000002','English','ad023000-0000-0000-0000-000000000001')$q$);
select zt_blocked('Parent P cannot link their own entry to a check-in', $q$update assessment_records set ai_assessment_id='ad023000-0000-0000-0000-000000000001' where id='e0230000-0000-0000-0000-000000000002'$q$);
update assessment_records set teacher_notes='parent edit' where id='e0230000-0000-0000-0000-000000000002';
select zt('Parent P can still change their own dashboard entry', (select teacher_notes from assessment_records where id='e0230000-0000-0000-0000-000000000002')='parent edit');
insert into assessment_records(student_id,subject,client_ref) values ('50230000-0000-0000-0000-000000000002','Art','parent-note-2');
select zt('Parent P can still add a dashboard entry', (select count(*) from assessment_records where client_ref='parent-note-2')=1);
delete from assessment_records where client_ref='parent-note-2';
select zt('Parent P can still delete their own dashboard entry', (select count(*) from assessment_records where client_ref='parent-note-2')=0);
rollback;

begin; select set_config('request.jwt.claim.sub','a0230000-0000-0000-0000-000000000003',true); set local role authenticated;
update assessment_records set teacher_notes='teacher note' where id='e0230000-0000-0000-0000-000000000001';
select zt('The assigned teacher can still add a note to the approved result', (select teacher_notes from assessment_records where id='e0230000-0000-0000-0000-000000000001')='teacher note');
select zt_blocked('The teacher cannot delete the approved result', $q$delete from assessment_records where id='e0230000-0000-0000-0000-000000000001'$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','a0230000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('Another family reads none of it', (select count(*) from assessment_records where id::text like 'e0230000-%')=0);
select zt_blocked('Another family cannot change it', $q$update assessment_records set score=1 where id='e0230000-0000-0000-0000-000000000001'$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','a0230000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt_blocked('The child cannot change the approved result', $q$update assessment_records set score=1 where id='e0230000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The child cannot delete it', $q$delete from assessment_records where id='e0230000-0000-0000-0000-000000000001'$q$);
rollback;

delete from assessment_records where id::text like 'e0230000-%';
delete from ai_assessments where id::text like 'ad023000-%';
delete from teacher_assignments where student_id::text like '50230000-%';
delete from students where id::text like '50230000-%';
delete from family_members where family_id::text like 'f0230000-%';
delete from family_groups where id::text like 'f0230000-%';
delete from profiles where id::text like 'a0230000-%';
