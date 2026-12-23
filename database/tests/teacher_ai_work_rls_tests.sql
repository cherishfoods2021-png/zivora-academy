-- Tests for 026 (the teacher approves the AI's work). Own seed.
-- Parent R (…01) in Family R with learner R1 (own login …04); Parent S (…02) in Family S; Teacher V (…03) teaches R1.
\set QUIET on
insert into auth.users(id) values
 ('a0260000-0000-0000-0000-000000000001'),('a0260000-0000-0000-0000-000000000002'),('a0260000-0000-0000-0000-000000000003'),('a0260000-0000-0000-0000-000000000004');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0260000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0260000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0260000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0260000-0000-0000-0000-000000000004','R1 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0260000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0260000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0260000-0000-0000-0000-00000000000a','a0260000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0260000-0000-0000-0000-00000000000b','a0260000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values ('50260000-0000-0000-0000-000000000001','f0260000-0000-0000-0000-00000000000a','R1','a0260000-0000-0000-0000-000000000004');
insert into teacher_assignments values ('a0260000-0000-0000-0000-000000000003','50260000-0000-0000-0000-000000000001');
set role service_role;
insert into progress_reports(id,student_id,kind,period_start,period_end,content) values
 ('e0260000-0000-0000-0000-000000000001','50260000-0000-0000-0000-000000000001','weekly','2027-01-04','2027-01-10','{"summary":"AI text"}');
insert into checkin_requests(id,student_id,subject,requested_by) values
 ('c0260000-0000-0000-0000-000000000001','50260000-0000-0000-0000-000000000001','Mathematics','a0260000-0000-0000-0000-000000000003');
reset role;
select zt('A new report starts as a draft', (select status from progress_reports where id='e0260000-0000-0000-0000-000000000001')='draft');
select zt_blocked('A report status must be draft, approved or rejected', $q$update progress_reports set status='sent' where id='e0260000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Only one open request per learner and subject', $q$insert into checkin_requests(student_id,subject) values ('50260000-0000-0000-0000-000000000001','Mathematics')$q$);
select zt('A change to a request is in the change log', (select count(*) from audit_log where table_name='checkin_requests' and record_id='c0260000-0000-0000-0000-000000000001')=1);

begin; select set_config('request.jwt.claim.sub','a0260000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent does not read a draft report', (select count(*) from progress_reports where id='e0260000-0000-0000-0000-000000000001')=0);
select zt('A parent reads their child''s check-in request', (select count(*) from checkin_requests where student_id='50260000-0000-0000-0000-000000000001')=1);
select zt_blocked('A parent cannot approve a report', $q$update progress_reports set status='approved' where id='e0260000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A parent cannot add a check-in request', $q$insert into checkin_requests(student_id,subject) values ('50260000-0000-0000-0000-000000000001','English')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0260000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads the draft report', (select count(*) from progress_reports where id='e0260000-0000-0000-0000-000000000001')=1);
select zt('The teacher reads the request', (select count(*) from checkin_requests where id='c0260000-0000-0000-0000-000000000001')=1);
select zt_blocked('The teacher cannot approve straight in the table (the server does it)', $q$update progress_reports set status='approved' where id='e0260000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The teacher cannot edit a report straight in the table', $q$update progress_reports set content='{}' where id='e0260000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The teacher cannot add a request straight in the table', $q$insert into checkin_requests(student_id,subject) values ('50260000-0000-0000-0000-000000000001','English')$q$);
select zt_blocked('The teacher cannot close a request straight in the table', $q$update checkin_requests set status='cancelled' where id='c0260000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0260000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads no report draft and no request (the server shows only the subject)', (select count(*) from progress_reports)=0 and (select count(*) from checkin_requests)=0);
rollback;

set role service_role;
update progress_reports set status='approved', reviewed_by='a0260000-0000-0000-0000-000000000003', reviewed_at=now(),
  ai_content=content, content='{"summary":"Edited by the teacher"}', edited_by='a0260000-0000-0000-0000-000000000003', edited_at=now()
  where id='e0260000-0000-0000-0000-000000000001';
update checkin_requests set status='done', closed_at=now() where id='c0260000-0000-0000-0000-000000000001';
insert into checkin_requests(student_id,subject,kind) values ('50260000-0000-0000-0000-000000000001','Mathematics','re-check');
reset role;
select zt('A new request can open once the earlier one is done', (select count(*) from checkin_requests where student_id='50260000-0000-0000-0000-000000000001')=2);
begin; select set_config('request.jwt.claim.sub','a0260000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent reads the report once approved, with the AI''s first version kept', (select (content->>'summary')='Edited by the teacher' and (ai_content->>'summary')='AI text' from progress_reports where id='e0260000-0000-0000-0000-000000000001'));
rollback;
begin; select set_config('request.jwt.claim.sub','a0260000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads neither the report nor the requests', (select count(*) from progress_reports where id='e0260000-0000-0000-0000-000000000001')=0 and (select count(*) from checkin_requests)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads no requests', $q$select 1/0 from checkin_requests$q$);
rollback;

delete from checkin_requests where student_id::text like '50260000-%';
delete from progress_reports where id::text like 'e0260000-%';
delete from teacher_assignments where student_id::text like '50260000-%';
delete from students where id::text like '50260000-%';
delete from family_members where family_id::text like 'f0260000-%';
delete from family_groups where id::text like 'f0260000-%';
delete from profiles where id::text like 'a0260000-%';
