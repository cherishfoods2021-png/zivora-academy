-- Tests for 015 (observation records). Same seed as the other test files.
\set QUIET on
-- Parent A records an observation for their child; who and in which role is stamped by the database.
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into observations(student_id,subject,objective_id,objective,observed_on,result,support,recorded_by,recorder_role)
  values ('5a200000-0000-0000-0000-000000000002','English','reading.word_reading.1.1','Reads aloud',current_date,'correct','independent','c1000000-0000-0000-0000-000000000001','teacher');
select zt('Parent A records an observation, stamped as the parent who recorded it',
  (select recorded_by='a1000000-0000-0000-0000-000000000001' and recorder_role='parent' from observations where student_id='5a200000-0000-0000-0000-000000000002'));
select zt_blocked('Parent A cannot record an observation for a Family B child', $q$insert into observations(student_id,subject,objective_id,objective,observed_on,result,support,recorder_role) values ('5b100000-0000-0000-0000-000000000001','English','reading.word_reading.1.1','x',current_date,'correct','independent','parent')$q$);
select zt_blocked('An observation cannot be dated in the future', $q$insert into observations(student_id,subject,objective_id,objective,observed_on,result,support,recorder_role) values ('5a200000-0000-0000-0000-000000000002','English','reading.word_reading.1.1','x',current_date+5,'correct','independent','parent')$q$);
select zt_blocked('An observation cannot be changed once saved', $q$update observations set result='incorrect'$q$);
select zt_blocked('An observation cannot be deleted', $q$delete from observations$q$);
commit;
-- The teacher records one for her learner.
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into observations(student_id,subject,objective_id,objective,observed_on,result,support,recorder_role)
  values ('5a100000-0000-0000-0000-000000000001','Mathematics','maths.number.1.1','Counts',current_date,'correct','hint','parent');
select zt('The teacher records an observation for her learner, stamped as the teacher',
  (select recorder_role='teacher' from observations where student_id='5a100000-0000-0000-0000-000000000001'));
select zt('The teacher sees only her learner''s observations', (select count(*) from observations)=1);
select zt_blocked('The teacher cannot record one for a learner she does not teach', $q$insert into observations(student_id,subject,objective_id,objective,observed_on,result,support,recorder_role) values ('5a200000-0000-0000-0000-000000000002','English','reading.word_reading.1.1','x',current_date,'correct','independent','teacher')$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('A child cannot see observations, not even about themselves', (select count(*) from observations)=0);
select zt_blocked('A child cannot record an observation', $q$insert into observations(student_id,subject,objective_id,objective,observed_on,result,support,recorder_role) values ('5a100000-0000-0000-0000-000000000001','Mathematics','maths.number.1.1','x',current_date,'correct','independent','parent')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B sees none of Family A''s observations', (select count(*) from observations)=0);
rollback;
select zt('A signed-out visitor has no access to observations', not has_table_privilege('anon','public.observations','select'));
select zt('Observations are in the audit log', (select count(*) from audit_log where table_name='observations' and action='insert')=2);
select zt('The family export includes observations', (select jsonb_array_length(zivora_export_family('fa000000-0000-0000-0000-000000000000')->'observations'))=2);
