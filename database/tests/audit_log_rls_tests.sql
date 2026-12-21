-- Tests for 012 (audit log). Same seed as the other test files.
\set QUIET on
-- A parent changes their child's record: logged with who and what changed.
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
update assessment_records set topic = 'fractions' where id = 'e0000000-0000-0000-0000-0000000000a1';
commit;
select zt('A parent''s change is logged with the parent as actor and only the changed column',
  exists (select 1 from audit_log where table_name='assessment_records' and action='update'
          and record_id='e0000000-0000-0000-0000-0000000000a1' and actor='a1000000-0000-0000-0000-000000000001'
          and actor_kind='user' and changed_columns=array['topic'] and new_values->>'topic'='fractions'
          and student_id='5a100000-0000-0000-0000-000000000001' and family_id='fa000000-0000-0000-0000-000000000000'));
-- The server (service role) inserts and deletes: logged as "server".
set role service_role;
insert into mastery_records(id,student_id,subject,skill) values ('ee000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','maths','halves');
delete from mastery_records where id='ee000000-0000-0000-0000-0000000000a1';
reset role;
select zt('Server inserts and deletes are logged as the server',
  (select count(*) from audit_log where record_id='ee000000-0000-0000-0000-0000000000a1' and actor_kind='server' and action in ('insert','delete'))=2);
-- Large values are not copied whole.
set role service_role;
insert into assessment_records(id,student_id,subject,teacher_notes) values ('e0000000-0000-0000-0000-0000000000a9','5a100000-0000-0000-0000-000000000001','maths',repeat('x',5000));
reset role;
select zt('A value over 2 KB is replaced by its size',
  (select new_values->'teacher_notes'->>'omitted_bytes' from audit_log where record_id='e0000000-0000-0000-0000-0000000000a9' and action='insert')::int > 5000);
-- Dashboard record groups: only the key is logged.
insert into family_app_state(family_id,key,value) values ('fa000000-0000-0000-0000-000000000000','zivora-test','{"secret":"contents"}');
select zt('Dashboard record groups log only which group changed, not its contents',
  (select new_values from audit_log where table_name='family_app_state' order by id desc limit 1) = '{"key":"zivora-test"}'::jsonb);
-- Nobody can change or delete the log.
select zt_blocked('The database owner cannot edit the log', $q$update audit_log set actor_kind='x'$q$);
select zt_blocked('The database owner cannot delete from the log', $q$delete from audit_log$q$);
set role service_role;
select zt_blocked('The server cannot write fake log entries', $q$insert into audit_log(actor_kind,table_name,action) values ('user','students','insert')$q$);
select zt_blocked('The server cannot delete from the log', $q$delete from audit_log$q$);
reset role;
-- Who can read it.
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A reads the log for Family A''s children only',
  (select count(*) from audit_log) > 0 and not exists (select 1 from audit_log where family_id is distinct from 'fa000000-0000-0000-0000-000000000000'));
select zt('Parent A does not see family-level entries without a child (admin only)',
  not exists (select 1 from audit_log where student_id is null));
select zt_blocked('Parent A cannot write to the log', $q$insert into audit_log(actor_kind,table_name,action) values ('user','students','insert')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B reads nothing about Family A', not exists (select 1 from audit_log where family_id='fa000000-0000-0000-0000-000000000000'));
rollback;
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('A child reads no audit entries', (select count(*) from audit_log)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A teacher reads no audit entries', (select count(*) from audit_log)=0);
rollback;
begin; set local role anon;
select zt_blocked('Anonymous users cannot read the log', $q$select 1/(select count(*) from audit_log)::int$q$);
rollback;
