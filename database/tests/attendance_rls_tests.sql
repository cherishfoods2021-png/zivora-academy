-- Tests for 035 (attendance). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1.
\set QUIET on
insert into auth.users(id) values
 ('a0350000-0000-0000-0000-000000000001'),('a0350000-0000-0000-0000-000000000002'),('a0350000-0000-0000-0000-000000000003'),('a0350000-0000-0000-0000-000000000004'),('a0350000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0350000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0350000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0350000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0350000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0350000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0350000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0350000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0350000-0000-0000-0000-00000000000a','a0350000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0350000-0000-0000-0000-00000000000b','a0350000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50350000-0000-0000-0000-000000000001','f0350000-0000-0000-0000-00000000000a','P1','a0350000-0000-0000-0000-000000000004'),
 ('50350000-0000-0000-0000-000000000002','f0350000-0000-0000-0000-00000000000a','P2','a0350000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0350000-0000-0000-0000-000000000003','50350000-0000-0000-0000-000000000001');


begin; select set_config('request.jwt.claim.sub','a0350000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into attendance_records(id,student_id,on_date,subject,status,note,marked_by_name) values
 ('c0350000-0000-0000-0000-000000000001','50350000-0000-0000-0000-000000000001',(now() at time zone 'Asia/Karachi')::date,'Day','late','Bus was late','Someone else');
select zt('The teacher marks attendance, stamped as theirs', (select marked_by='a0350000-0000-0000-0000-000000000003' and marked_by_name='Teacher W' from attendance_records where id='c0350000-0000-0000-0000-000000000001'));
update attendance_records set status='present', note=null where id='c0350000-0000-0000-0000-000000000001';
select zt('The teacher corrects a mark', (select status='present' from attendance_records where id='c0350000-0000-0000-0000-000000000001'));
select zt_blocked('No second mark for the same learner, day and subject', $q$insert into attendance_records(student_id,on_date,status) values ('50350000-0000-0000-0000-000000000001',(now() at time zone 'Asia/Karachi')::date,'absent')$q$);
select zt_blocked('No marks for a future day', $q$insert into attendance_records(student_id,on_date,status) values ('50350000-0000-0000-0000-000000000001',(now() at time zone 'Asia/Karachi')::date + 1,'present')$q$);
select zt_blocked('Only the four kinds of mark', $q$insert into attendance_records(student_id,on_date,subject,status) values ('50350000-0000-0000-0000-000000000001',(now() at time zone 'Asia/Karachi')::date,'Maths','bunked')$q$);
select zt_blocked('A mark cannot move to another day', $q$update attendance_records set on_date=on_date - 1 where id='c0350000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Attendance is never deleted', $q$delete from attendance_records where id='c0350000-0000-0000-0000-000000000001'$q$);
select zt_blocked('No marks for a learner the teacher doesn''t teach', $q$insert into attendance_records(student_id,on_date,status) values ('50350000-0000-0000-0000-000000000002',(now() at time zone 'Asia/Karachi')::date,'present')$q$);
commit;
select zt('Attendance changes are in the change log', (select count(*) from audit_log where table_name='attendance_records' and student_id='50350000-0000-0000-0000-000000000001')>=2);

begin; select set_config('request.jwt.claim.sub','a0350000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads the attendance', (select count(*) from attendance_records)=1);
select zt_blocked('The parent cannot mark attendance', $q$insert into attendance_records(student_id,on_date,subject,status) values ('50350000-0000-0000-0000-000000000001',(now() at time zone 'Asia/Karachi')::date,'English','present')$q$);
select zt_blocked('The parent cannot change a mark', $q$update attendance_records set status='excused' where id='c0350000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0350000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads none of it', (select count(*) from attendance_records)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0350000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none of it', (select count(*) from attendance_records)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from attendance_records$q$);
rollback;
select zt('The family export includes attendance', (select jsonb_array_length(zivora_export_family('f0350000-0000-0000-0000-00000000000a')->'attendance_records')=1));

delete from attendance_records where student_id::text like '50350000-%';
delete from teacher_assignments where student_id::text like '50350000-%';
delete from students where id::text like '50350000-%';
delete from family_members where family_id::text like 'f0350000-%';
delete from family_groups where id::text like 'f0350000-%';
delete from profiles where id::text like 'a0350000-%';
