-- Tests for 038 (the AI teaching assistant's saved questions). Own seed.
-- Teacher V (…03) teaches R1; Teacher W (…05) teaches no one here; Parent R (…01); Admin O (…06).
\set QUIET on
insert into auth.users(id) values
 ('a0380000-0000-0000-0000-000000000001'),('a0380000-0000-0000-0000-000000000003'),('a0380000-0000-0000-0000-000000000005'),('a0380000-0000-0000-0000-000000000006');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0380000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0380000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0380000-0000-0000-0000-000000000005','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa');
insert into profiles(id,display_name,role,organisation_id,admin_level) values
 ('a0380000-0000-0000-0000-000000000006','Admin O','admin','00000000-0000-0000-0000-0000000000aa','owner');
insert into family_groups(id,organisation_id,name) values ('f0380000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R');
insert into family_members(family_id,profile_id,relationship,member_role) values ('f0380000-0000-0000-0000-00000000000a','a0380000-0000-0000-0000-000000000001','parent','guardian');
insert into students(id,family_id,display_name) values ('50380000-0000-0000-0000-000000000001','f0380000-0000-0000-0000-00000000000a','R1');
insert into teacher_assignments values ('a0380000-0000-0000-0000-000000000003','50380000-0000-0000-0000-000000000001');
-- The server writes these with its own key.
insert into teacher_assistant_requests(teacher_profile_id,student_id,question,answer) values
 ('a0380000-0000-0000-0000-000000000003','50380000-0000-0000-0000-000000000001','Why are halves hard?','{"answer":"Try strips"}');
select zt('A saved question is in the change log', (select count(*) from audit_log where table_name='teacher_assistant_requests' and student_id='50380000-0000-0000-0000-000000000001')=1);

begin; select set_config('request.jwt.claim.sub','a0380000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads their own questions and answers', (select count(*) from teacher_assistant_requests)=1);
select zt_blocked('A teacher cannot write an answer themselves', $q$insert into teacher_assistant_requests(teacher_profile_id,question) values ('a0380000-0000-0000-0000-000000000003','made up')$q$);
select zt_blocked('A teacher cannot change an answer', $q$update teacher_assistant_requests set question='changed'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0380000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('Another teacher reads none', (select count(*) from teacher_assistant_requests)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0380000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent reads none', (select count(*) from teacher_assistant_requests)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0380000-0000-0000-0000-000000000006',true); set local role authenticated;
select zt('An owner admin reads them for oversight', (select count(*) from teacher_assistant_requests where student_id='50380000-0000-0000-0000-000000000001')=1);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from teacher_assistant_requests$q$);
rollback;
select zt('The family export includes what the assistant said about the child', (select jsonb_array_length(zivora_export_family('f0380000-0000-0000-0000-00000000000a')->'teacher_assistant_requests'))=1);

delete from teacher_assistant_requests where student_id::text like '50380000-%';
delete from teacher_assistant_requests where teacher_profile_id::text like 'a0380000-%';
delete from teacher_assignments where student_id::text like '50380000-%';
