-- Tests for 008 (tutor sessions). Runs after the other test files on the same
-- database and reuses their seed: Family A = Parent A (a1), Child A1 (signed in
-- as a2, learner 5a1); Family B = Parent B (b1), B1; Teacher (c1) assigned to A1.
\set QUIET on

set role service_role;
insert into tutor_sessions(id,student_id,subject,goal,status,evidence) values
 ('7d000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','Mathematics','Halves','finished',
  '[{"objective":"Halves","task":"half of 8","response":"4","result":"correct","support":"independent"}]'),
 ('7d000000-0000-0000-0000-0000000000b1','5b100000-0000-0000-0000-000000000001','English','Rhymes','open','[]');
reset role;
select zt_blocked('Only one open tutor session per learner',
  $q$insert into tutor_sessions(student_id,subject) values ('5b100000-0000-0000-0000-000000000001','Science')$q$);
select zt_blocked('Session status must be open or finished',
  $q$insert into tutor_sessions(student_id,subject,status) values ('5a100000-0000-0000-0000-000000000001','Science','approved')$q$);

begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Child reads no tutor session rows directly (only their chat, through the server)', (select count(*) from tutor_sessions)=0);
select zt_blocked('Child cannot start a tutor session directly', $q$insert into tutor_sessions(student_id,subject) values ('5a100000-0000-0000-0000-000000000001','Science')$q$);
select zt_blocked('Child cannot change the evidence of a session', $q$update tutor_sessions set evidence='[]' where id='7d000000-0000-0000-0000-0000000000a1'$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A reads their child''s tutor session', (select count(*) from tutor_sessions)=1 and (select goal from tutor_sessions)='Halves');
select zt_blocked('Parent A cannot edit a tutor session', $q$update tutor_sessions set goal='x' where id='7d000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Parent A cannot delete a tutor session', $q$delete from tutor_sessions where id='7d000000-0000-0000-0000-0000000000a1'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Assigned teacher reads the learner''s tutor session', (select count(*) from tutor_sessions)=1);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B sees only Family B tutor sessions', (select count(*) from tutor_sessions)=1 and (select student_id from tutor_sessions)='5b100000-0000-0000-0000-000000000001');
rollback;
begin; set local role anon;
select zt('A signed-out visitor sees no tutor sessions', (select count(*) from tutor_sessions)=0);
rollback;
