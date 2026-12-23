-- Tests for 009 (skill progress). Same seed as the other test files.
\set QUIET on
set role service_role;
insert into skill_progress(student_id,subject,skill_key,skill,status,independent_count) values
 ('5a100000-0000-0000-0000-000000000001','Mathematics','halves','Halves','Demonstrated independently',2),
 ('5b100000-0000-0000-0000-000000000001','Mathematics','halves','Halves','Developing',1);
reset role;
select zt_blocked('One row per learner, subject and skill',
  $q$insert into skill_progress(student_id,subject,skill_key,skill,status) values ('5a100000-0000-0000-0000-000000000001','Mathematics','halves','Halves','Developing')$q$);
select zt_blocked('Only the five blueprint labels are allowed',
  $q$insert into skill_progress(student_id,subject,skill_key,skill,status) values ('5a100000-0000-0000-0000-000000000001','Mathematics','thirds','Thirds','Expert')$q$);
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Child reads no mastery statuses', (select count(*) from skill_progress)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A reads only their child''s skills', (select count(*) from skill_progress)=1 and (select status from skill_progress)='Demonstrated independently');
select zt_blocked('Parent A cannot set a mastery status by hand', $q$update skill_progress set status='Secure mastery'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Assigned teacher reads the learner''s skills', (select count(*) from skill_progress)=1);
select zt_blocked('Teacher cannot set a mastery status by hand', $q$insert into skill_progress(student_id,subject,skill_key,skill,status) values ('5a100000-0000-0000-0000-000000000001','Mathematics','x','X','Secure mastery')$q$);
rollback;
