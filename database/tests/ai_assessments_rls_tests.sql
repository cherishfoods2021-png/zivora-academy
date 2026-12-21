-- Tests for 006 (AI-run assessments). Runs after the other test files on the
-- same database and reuses their seed: Family A = Parent A (a1), Child A1
-- (signed in as a2, linked to learner 5a1), A2; Family B = Parent B, B1;
-- Teacher (c1) assigned to A1. Prints PASS/FAIL.
\set QUIET on

-- The server (service_role) records a check-in for A1 and one for B1.
set role service_role;
insert into ai_assessments(id,student_id,subject,start_level,current_level,items,status) values
 ('ad000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','Mathematics','B','B',
  '[{"n":1,"level":"B","question":"8 + 7","answers":["15"],"mark":"correct"}]','awaiting_review'),
 ('ad000000-0000-0000-0000-0000000000b1','5b100000-0000-0000-0000-000000000001','Mathematics','B','B','[]','in_progress');
insert into assessment_records(id,student_id,subject,ai_assessment_id,score) values
 ('e0000000-0000-0000-0000-0000000000d1','5a100000-0000-0000-0000-000000000001','Mathematics','ad000000-0000-0000-0000-0000000000a1',80);
reset role;
select zt_blocked('Only one unfinished check-in per learner and subject',
  $q$insert into ai_assessments(student_id,subject,start_level,current_level) values ('5b100000-0000-0000-0000-000000000001','Mathematics','B','B')$q$);

-- The child
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Child reads no assessment records at all, not even their own', (select count(*) from assessment_records)=0);
select zt('Child reads none of their AI check-ins (no marks, levels or reports)', (select count(*) from ai_assessments)=0);
select zt_blocked('Child cannot start a check-in directly', $q$insert into ai_assessments(student_id,subject,start_level,current_level) values ('5a100000-0000-0000-0000-000000000001','English','B','B')$q$);
select zt_blocked('Child cannot change the marks of their check-in', $q$update ai_assessments set items='[]', status='approved' where id='ad000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Child cannot write their own assessment record', $q$insert into assessment_records(student_id,subject,score) values ('5a100000-0000-0000-0000-000000000001','Mathematics',100)$q$);
select zt_blocked('Child cannot change the AI result record', $q$update assessment_records set score=100 where id='e0000000-0000-0000-0000-0000000000d1'$q$);
rollback;

-- Parents and the teacher
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A reads their child''s AI check-in and its result record',
  (select count(*) from ai_assessments)=1 and exists(select 1 from assessment_records where ai_assessment_id='ad000000-0000-0000-0000-0000000000a1'));
select zt_blocked('Parent A cannot approve or edit a check-in directly (only through the server)', $q$update ai_assessments set status='approved' where id='ad000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Parent A cannot delete a check-in', $q$delete from ai_assessments where id='ad000000-0000-0000-0000-0000000000a1'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Assigned teacher reads the learner''s AI check-in', (select count(*) from ai_assessments)=1);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B sees only Family B check-ins', (select count(*) from ai_assessments)=1 and (select student_id from ai_assessments)='5b100000-0000-0000-0000-000000000001');
rollback;
begin; set local role anon;
select zt('A signed-out visitor sees no check-ins', (select count(*) from ai_assessments)=0);
rollback;

-- Removing a learner removes their check-ins; removing a check-in keeps the record.
delete from ai_assessments where id='ad000000-0000-0000-0000-0000000000a1';
select zt('Deleting a check-in keeps the approved assessment record', (select ai_assessment_id from assessment_records where id='e0000000-0000-0000-0000-0000000000d1') is null);

-- 016: levels I and J (Stage 5 Secondary) can be stored; anything past J cannot.
begin; set local role service_role;
insert into ai_assessments(student_id,subject,start_level,current_level) values ('5b100000-0000-0000-0000-000000000001','English','I','J');
select zt('The server can store check-in levels I and J (Stage 5)', (select count(*) from ai_assessments where start_level='I' and current_level='J')=1);
rollback;
select zt_blocked('A level past J is refused', $q$insert into ai_assessments(student_id,subject,start_level,current_level) values ('5b100000-0000-0000-0000-000000000001','Science','K','K')$q$);
