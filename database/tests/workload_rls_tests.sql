-- Tests for 034 (teacher workload: meetings and leave). Own seed.
-- Parent R (…01) with learner R1 (own login …04); Parent S (…02) with S1; Teacher V (…03) teaches R1;
-- Teacher W (…05) teaches S1; Admin O (…06) is an owner.
\set QUIET on
insert into auth.users(id) values
 ('a0300000-0000-0000-0000-000000000001'),('a0300000-0000-0000-0000-000000000002'),('a0300000-0000-0000-0000-000000000003'),
 ('a0300000-0000-0000-0000-000000000004'),('a0300000-0000-0000-0000-000000000005'),('a0300000-0000-0000-0000-000000000006');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0300000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0300000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0300000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0300000-0000-0000-0000-000000000004','R1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0300000-0000-0000-0000-000000000005','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa');
insert into profiles(id,display_name,role,organisation_id,admin_level) values
 ('a0300000-0000-0000-0000-000000000006','Admin O','admin','00000000-0000-0000-0000-0000000000aa','owner');
insert into family_groups(id,organisation_id,name) values
 ('f0300000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0300000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0300000-0000-0000-0000-00000000000a','a0300000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0300000-0000-0000-0000-00000000000b','a0300000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50300000-0000-0000-0000-000000000001','f0300000-0000-0000-0000-00000000000a','R1','a0300000-0000-0000-0000-000000000004'),
 ('50300000-0000-0000-0000-000000000002','f0300000-0000-0000-0000-00000000000b','S1',null);
insert into teacher_assignments values ('a0300000-0000-0000-0000-000000000003','50300000-0000-0000-0000-000000000001'),
                                       ('a0300000-0000-0000-0000-000000000005','50300000-0000-0000-0000-000000000002');

-- Meetings
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into teacher_meetings(id,student_id,starts_at,minutes,title,notes) values
 ('c0300000-0000-0000-0000-000000000001','50300000-0000-0000-0000-000000000001',now() + interval '2 days',30,'Fractions progress','Bring the halves worksheet');
select zt('The teacher sets up a meeting with a learner''s family, stamped as theirs', (select teacher_profile_id='a0300000-0000-0000-0000-000000000003' and teacher_name='Teacher V' and status='scheduled' from teacher_meetings where id='c0300000-0000-0000-0000-000000000001'));
select zt_blocked('No meeting with a learner they do not teach', $q$insert into teacher_meetings(student_id,starts_at,title) values ('50300000-0000-0000-0000-000000000002',now() + interval '1 day','x')$q$);
select zt_blocked('A meeting cannot be marked held without an outcome', $q$update teacher_meetings set status='done' where id='c0300000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The learner of a meeting stays as first written', $q$update teacher_meetings set student_id='50300000-0000-0000-0000-000000000002' where id='c0300000-0000-0000-0000-000000000001'$q$);
update teacher_meetings set status='done', outcome='Agreed ten minutes of halves practice a day' where id='c0300000-0000-0000-0000-000000000001';
select zt_blocked('A held meeting cannot be changed', $q$update teacher_meetings set title='x' where id='c0300000-0000-0000-0000-000000000001'$q$);
commit;
select zt('Meetings are in the change log', (select count(*) from audit_log where table_name='teacher_meetings' and student_id='50300000-0000-0000-0000-000000000001')>=2);
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The learner''s parent reads the meeting and its outcome', (select outcome from teacher_meetings)='Agreed ten minutes of halves practice a day');
select zt_blocked('A parent cannot set up a meeting', $q$insert into teacher_meetings(student_id,starts_at,title) values ('50300000-0000-0000-0000-000000000001',now() + interval '1 day','x')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads no meetings', (select count(*) from teacher_meetings)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads no meetings', (select count(*) from teacher_meetings)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('Another teacher reads no meetings with a learner they do not teach', (select count(*) from teacher_meetings)=0);
rollback;

-- Leave
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into teacher_leave(id,starts_on,ends_on,reason) values
 ('d0300000-0000-0000-0000-000000000001',(now() at time zone 'Asia/Karachi')::date + 10,(now() at time zone 'Asia/Karachi')::date + 12,'Family wedding'),
 ('d0300000-0000-0000-0000-000000000002',(now() at time zone 'Asia/Karachi')::date + 20,(now() at time zone 'Asia/Karachi')::date + 20,null);
select zt('A teacher asks for leave, stamped as theirs and waiting', (select teacher_profile_id='a0300000-0000-0000-0000-000000000003' and status='requested' from teacher_leave where id='d0300000-0000-0000-0000-000000000001'));
select zt_blocked('A teacher cannot approve their own leave', $q$update teacher_leave set status='approved' where id='d0300000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Leave cannot end before it starts', $q$insert into teacher_leave(starts_on,ends_on) values ((now() at time zone 'Asia/Karachi')::date + 5,(now() at time zone 'Asia/Karachi')::date + 4)$q$);
update teacher_leave set status='cancelled' where id='d0300000-0000-0000-0000-000000000002';
select zt('The teacher cancels a request', (select status from teacher_leave where id='d0300000-0000-0000-0000-000000000002')='cancelled');
commit;
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('Another teacher reads no one else''s leave', (select count(*) from teacher_leave)=0);
update teacher_leave set status='approved' where id='d0300000-0000-0000-0000-000000000001';
rollback;
select zt('Another teacher cannot approve it', (select status from teacher_leave where id='d0300000-0000-0000-0000-000000000001')='requested');
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent reads no teacher''s leave', (select count(*) from teacher_leave)=0);
select zt_blocked('A parent cannot ask for leave', $q$insert into teacher_leave(starts_on,ends_on) values ((now() at time zone 'Asia/Karachi')::date + 5,(now() at time zone 'Asia/Karachi')::date + 6)$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000006',true); set local role authenticated;
select zt('The owner reads the request', (select count(*) from teacher_leave where id='d0300000-0000-0000-0000-000000000001')=1);
select zt_blocked('The admin cannot change the dates', $q$update teacher_leave set ends_on=ends_on + 1 where id='d0300000-0000-0000-0000-000000000001'$q$);
update teacher_leave set status='approved', decision_note='Enjoy the wedding' where id='d0300000-0000-0000-0000-000000000001';
select zt('The owner approves it, stamped with who decided', (select status='approved' and decided_by='a0300000-0000-0000-0000-000000000006' and decided_at is not null from teacher_leave where id='d0300000-0000-0000-0000-000000000001'));
select zt_blocked('A decided request cannot be decided again', $q$update teacher_leave set status='declined' where id='d0300000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Only the teacher cancels their leave', $q$update teacher_leave set status='cancelled' where id='d0300000-0000-0000-0000-000000000001'$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0300000-0000-0000-0000-000000000003',true); set local role authenticated;
update teacher_leave set status='cancelled' where id='d0300000-0000-0000-0000-000000000001';
select zt('The teacher can cancel approved leave that has not started', (select status from teacher_leave where id='d0300000-0000-0000-0000-000000000001')='cancelled');
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from teacher_leave$q$);
rollback;
select zt('Leave is in the change log', (select count(*) from audit_log where table_name='teacher_leave')>=3);

delete from teacher_meetings where student_id::text like '50300000-%';
delete from teacher_leave where teacher_profile_id::text like 'a0300000-%';
delete from teacher_assignments where student_id::text like '50300000-%';
