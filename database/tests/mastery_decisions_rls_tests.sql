-- Tests for 027 (mastery decisions). Own seed.
-- Parent R (…01) in Family R with learner R1 (own login …04); Parent S (…02) in Family S; Teacher V (…03) teaches R1.
\set QUIET on
insert into auth.users(id) values
 ('a0270000-0000-0000-0000-000000000001'),('a0270000-0000-0000-0000-000000000002'),('a0270000-0000-0000-0000-000000000003'),('a0270000-0000-0000-0000-000000000004');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0270000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0270000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0270000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0270000-0000-0000-0000-000000000004','R1 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0270000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0270000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0270000-0000-0000-0000-00000000000a','a0270000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0270000-0000-0000-0000-00000000000b','a0270000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values ('50270000-0000-0000-0000-000000000001','f0270000-0000-0000-0000-00000000000a','R1','a0270000-0000-0000-0000-000000000004');
insert into teacher_assignments values ('a0270000-0000-0000-0000-000000000003','50270000-0000-0000-0000-000000000001');
set role service_role;
insert into mastery_decisions(id,student_id,subject,skill_key,skill,decision,ai_status,teacher_status,reason,decided_by) values
 ('d0270000-0000-0000-0000-000000000001','50270000-0000-0000-0000-000000000001','Mathematics','halves','Halves','lower','Demonstrated independently','Developing','Needed the picture each time','a0270000-0000-0000-0000-000000000003');
reset role;
select zt_blocked('Lowering a level needs a reason', $q$insert into mastery_decisions(student_id,subject,skill_key,skill,decision,ai_status,teacher_status) values ('50270000-0000-0000-0000-000000000001','Mathematics','halves','Halves','lower','Demonstrated independently','Developing')$q$);
select zt_blocked('Asking for more practice sets no level', $q$insert into mastery_decisions(student_id,subject,skill_key,skill,decision,ai_status,teacher_status,reason) values ('50270000-0000-0000-0000-000000000001','Mathematics','halves','Halves','more_practice','Demonstrated independently','Developing','x')$q$);
select zt_blocked('A decision cannot be changed, even by the server', $q$update mastery_decisions set reason='changed' where id='d0270000-0000-0000-0000-000000000001'$q$);
select zt('A decision is in the change log', (select count(*) from audit_log where table_name='mastery_decisions' and record_id='d0270000-0000-0000-0000-000000000001')=1);

begin; select set_config('request.jwt.claim.sub','a0270000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads the decision', (select count(*) from mastery_decisions)=1);
select zt_blocked('The teacher cannot write a decision straight into the table (the server does it)', $q$insert into mastery_decisions(student_id,subject,skill_key,skill,decision,ai_status) values ('50270000-0000-0000-0000-000000000001','Mathematics','halves','Halves','confirm','Demonstrated independently')$q$);
select zt_blocked('The teacher cannot delete a decision', $q$delete from mastery_decisions where id='d0270000-0000-0000-0000-000000000001' returning 1/0$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0270000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads their child''s decision', (select count(*) from mastery_decisions)=1);
select zt_blocked('The parent cannot add a decision', $q$insert into mastery_decisions(student_id,subject,skill_key,skill,decision,ai_status) values ('50270000-0000-0000-0000-000000000001','Mathematics','halves','Halves','confirm','Demonstrated independently')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0270000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads no decision', (select count(*) from mastery_decisions)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0270000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads no decision', (select count(*) from mastery_decisions)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from mastery_decisions$q$);
rollback;

delete from mastery_decisions where student_id::text like '50270000-%';
delete from teacher_assignments where student_id::text like '50270000-%';
delete from students where id::text like '50270000-%';
delete from family_members where family_id::text like 'f0270000-%';
delete from family_groups where id::text like 'f0270000-%';
delete from profiles where id::text like 'a0270000-%';
