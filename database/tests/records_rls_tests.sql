-- Row Level Security tests for 004 (assessments, mastery, reflections).
-- Runs after rls_tests.sql on the same test database (it reuses that seed:
-- Family A = Parent A, Child A1 (signed in), A2; Family B = Parent B, B1;
-- Teacher assigned to A1). Prints PASS/FAIL.
\set QUIET on

insert into mastery_records(id,student_id,client_ref,subject,skill) values
 ('d0000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','1','maths','counting'),
 ('d0000000-0000-0000-0000-0000000000a2','5a200000-0000-0000-0000-000000000002','1','maths','counting'),
 ('d0000000-0000-0000-0000-0000000000b1','5b100000-0000-0000-0000-000000000001','1','maths','counting');
insert into learner_reflections(id,student_id,client_ref,learned) values
 ('d1000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','1','fractions'),
 ('d1000000-0000-0000-0000-0000000000a2','5a200000-0000-0000-0000-000000000002','1','fractions'),
 ('d1000000-0000-0000-0000-0000000000b1','5b100000-0000-0000-0000-000000000001','1','fractions');
insert into family_app_state(family_id,key,value) values ('fa000000-0000-0000-0000-000000000000','zivora-growth-points-v21','{}');

-- Parent A
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A sees both children''s mastery records only', (select count(*) from mastery_records)=2);
select zt('Parent A sees both children''s reflections only', (select count(*) from learner_reflections)=2);
select zt_blocked('Parent A cannot add mastery for a Family B child', $q$insert into mastery_records(student_id,subject,skill) values ('5b100000-0000-0000-0000-000000000001','x','y')$q$);
select zt_blocked('Parent A cannot add a reflection for a Family B child', $q$insert into learner_reflections(student_id,learned) values ('5b100000-0000-0000-0000-000000000001','x')$q$);
select zt_blocked('Parent A cannot delete a Family B assessment', $q$delete from assessment_records where id='e0000000-0000-0000-0000-0000000000b1'$q$);
select zt_blocked('Parent A cannot move a record to a Family B child', $q$update mastery_records set student_id='5b100000-0000-0000-0000-000000000001' where id='d0000000-0000-0000-0000-0000000000a2'$q$);
insert into mastery_records(student_id,subject,skill,recorded_by) values ('5a200000-0000-0000-0000-000000000002','maths','place value','c1000000-0000-0000-0000-000000000001');
select zt('Parent A can add mastery for their child, recorded as Parent A', (select recorded_by from mastery_records where skill='place value')='a1000000-0000-0000-0000-000000000001');
delete from assessment_records where id='e0000000-0000-0000-0000-0000000000a2';
select zt('Parent A can delete their child''s assessment', not exists(select 1 from assessment_records where id='e0000000-0000-0000-0000-0000000000a2'));
rollback;

-- Teacher (assigned to A1 only)
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Teacher reads only the assigned learner''s mastery and reflections', (select count(*) from mastery_records)=1 and (select count(*) from learner_reflections)=1);
insert into assessment_records(id,student_id,subject) values ('e0000000-0000-0000-0000-0000000000c1','5a100000-0000-0000-0000-000000000001','teacher check');
insert into mastery_records(student_id,subject,skill) values ('5a100000-0000-0000-0000-000000000001','maths','teacher seen');
select zt('Teacher can add mastery for the assigned learner', (select count(*) from mastery_records where skill='teacher seen')=1);
select zt_blocked('Teacher cannot add mastery for an unassigned learner', $q$insert into mastery_records(student_id,subject,skill) values ('5a200000-0000-0000-0000-000000000002','x','y')$q$);
select zt_blocked('Teacher cannot write a learner''s reflection', $q$insert into learner_reflections(student_id,learned) values ('5a100000-0000-0000-0000-000000000001','x')$q$);
select zt_blocked('Teacher cannot delete assessments', $q$delete from assessment_records where id='e0000000-0000-0000-0000-0000000000a1'$q$);
-- Parent A edits the teacher's assessment: who saved it must not change.
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
update assessment_records set teacher_notes='parent edit', assessed_by='a1000000-0000-0000-0000-000000000001' where id='e0000000-0000-0000-0000-0000000000c1';
select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true);
select zt('Editing an assessment keeps who first saved it', (select assessed_by from assessment_records where id='e0000000-0000-0000-0000-0000000000c1')='c1000000-0000-0000-0000-000000000001');
rollback;

-- Child A1 (signed in as a learner)
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Child reads their own mastery and reflections only', (select count(*) from mastery_records)=1 and (select count(*) from learner_reflections)=1
  and (select student_id from mastery_records)='5a100000-0000-0000-0000-000000000001');
insert into learner_reflections(student_id,learned,feeling) values ('5a100000-0000-0000-0000-000000000001','my own words','Confident');
select zt('Child can add their own reflection', (select count(*) from learner_reflections where learned='my own words')=1);
select zt_blocked('Child cannot add a sibling''s reflection', $q$insert into learner_reflections(student_id,learned) values ('5a200000-0000-0000-0000-000000000002','x')$q$);
select zt_blocked('Child cannot change a reflection afterwards', $q$update learner_reflections set learned='x' where id='d1000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Child cannot mark their own mastery', $q$insert into mastery_records(student_id,subject,skill) values ('5a100000-0000-0000-0000-000000000001','x','y')$q$);
select zt_blocked('Child cannot edit their own mastery', $q$update mastery_records set status='Mastered' where id='d0000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Child cannot delete their own assessment', $q$delete from assessment_records where id='e0000000-0000-0000-0000-0000000000a1'$q$);
select zt('Child cannot read the family''s shared dashboard records', (select count(*) from family_app_state)=0);
rollback;

-- Parent B
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B sees no Family A mastery or reflections', (select count(*) from mastery_records where student_id<>'5b100000-0000-0000-0000-000000000001')=0
  and (select count(*) from learner_reflections where student_id<>'5b100000-0000-0000-0000-000000000001')=0);
rollback;

-- Signed-out visitor
begin; set local role anon;
select zt('Signed-out visitor sees no mastery or reflections', (select count(*) from mastery_records)=0 and (select count(*) from learner_reflections)=0);
select zt_blocked('Signed-out visitor cannot add a reflection', $q$insert into learner_reflections(student_id,learned) values ('5a100000-0000-0000-0000-000000000001','x')$q$);
rollback;
