-- Tests for 019 (classes and timetables). Own seed: earlier test files delete Family A.
\set QUIET on
insert into auth.users(id) values
 ('ad900000-0000-0000-0000-000000000001'),('a9100000-0000-0000-0000-000000000001'),
 ('b9100000-0000-0000-0000-000000000001'),('c9100000-0000-0000-0000-000000000001');
insert into profiles(id,display_name,role,organisation_id) values
 ('ad900000-0000-0000-0000-000000000001','Admin 19','admin','00000000-0000-0000-0000-0000000000aa'),
 ('a9100000-0000-0000-0000-000000000001','Parent X','parent','00000000-0000-0000-0000-0000000000aa'),
 ('b9100000-0000-0000-0000-000000000001','Parent Y','parent','00000000-0000-0000-0000-0000000000aa'),
 ('c9100000-0000-0000-0000-000000000001','Teacher 19','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f9a00000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family X'),
 ('f9b00000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family Y');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f9a00000-0000-0000-0000-000000000000','a9100000-0000-0000-0000-000000000001','parent','guardian'),
 ('f9b00000-0000-0000-0000-000000000000','b9100000-0000-0000-0000-000000000001','parent','guardian');
insert into students(id,family_id,display_name) values
 ('59a00000-0000-0000-0000-000000000001','f9a00000-0000-0000-0000-000000000000','X1'),
 ('59b00000-0000-0000-0000-000000000001','f9b00000-0000-0000-0000-000000000000','Y1'),
 ('59b00000-0000-0000-0000-000000000002','f9b00000-0000-0000-0000-000000000000','Y2');
insert into teacher_assignments values ('c9100000-0000-0000-0000-000000000001','59a00000-0000-0000-0000-000000000001');

begin; select set_config('request.jwt.claim.sub','ad900000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into class_groups(id,name) values ('9c000000-0000-0000-0000-000000000001','Morning group'),('9c000000-0000-0000-0000-000000000002','Y only');
insert into class_group_members(group_id,student_id) values
 ('9c000000-0000-0000-0000-000000000001','59a00000-0000-0000-0000-000000000001'),
 ('9c000000-0000-0000-0000-000000000001','59b00000-0000-0000-0000-000000000001'),
 ('9c000000-0000-0000-0000-000000000002','59b00000-0000-0000-0000-000000000002');
insert into timetable_slots(group_id,subject,weekday,starts_at,minutes,teacher_profile_id) values
 ('9c000000-0000-0000-0000-000000000001','Mathematics',1,'09:00',45,'c9100000-0000-0000-0000-000000000001'),
 ('9c000000-0000-0000-0000-000000000002','English',2,'10:00',30,null);
insert into academic_terms(name,starts_on,ends_on) values ('Spring 2027','2027-01-04','2027-03-26');
insert into holidays(name,starts_on,ends_on) values ('Pakistan Day','2027-03-23','2027-03-23');
select zt('The admin sets up classes, members, slots, a term and a holiday',
  (select count(*) from class_groups)=2 and (select count(*) from class_group_members)=3 and (select count(*) from timetable_slots)=2
  and (select count(*) from academic_terms)=1 and (select count(*) from holidays)=1);
commit;

begin; select set_config('request.jwt.claim.sub','a9100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent sees only the classes their child is in', (select string_agg(name, ',') from class_groups)='Morning group');
select zt('A parent sees only their own child''s membership, not other families''', (select count(*) from class_group_members)=1);
select zt('A parent sees their child''s class timetable', (select count(*) from timetable_slots)=1);
select zt('A parent sees terms and holidays', (select count(*) from academic_terms)=1 and (select count(*) from holidays)=1);
select zt_blocked('A parent cannot add a class', $q$insert into class_groups(name) values ('Mine')$q$);
select zt_blocked('A parent cannot move their child into another class', $q$insert into class_group_members values ('9c000000-0000-0000-0000-000000000002','59a00000-0000-0000-0000-000000000001')$q$);
select zt_blocked('A parent cannot change a slot', $q$update timetable_slots set minutes=10$q$);
select zt_blocked('A parent cannot add a holiday', $q$insert into holidays(name,starts_on,ends_on) values ('Mine','2027-01-01','2027-01-01')$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','b9100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Another family sees its own two classes and both its children''s memberships', (select count(*) from class_groups)=2 and (select count(*) from class_group_members)=2);
rollback;

begin; select set_config('request.jwt.claim.sub','c9100000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A teacher sees the class they teach and their slot only', (select string_agg(name, ',') from class_groups)='Morning group' and (select count(*) from timetable_slots)=1);
select zt('A teacher sees only their own learners in that class', (select count(*) from class_group_members)=1);
select zt_blocked('A teacher cannot change the timetable', $q$update timetable_slots set weekday=3$q$);
rollback;

begin; set local role anon;
select zt('Someone not signed in sees nothing', (select count(*) from class_groups)=0 and (select count(*) from timetable_slots)=0 and (select count(*) from holidays)=0);
rollback;
