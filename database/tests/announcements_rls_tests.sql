-- Tests for 020 (announcements). Own seed: earlier test files delete Family A.
\set QUIET on
insert into auth.users(id) values
 ('ad200000-0000-0000-0000-000000000001'),('a2000000-0000-0000-0000-000000000001'),
 ('c2000000-0000-0000-0000-000000000001'),('c2000000-0000-0000-0000-000000000002'),
 ('d2000000-0000-0000-0000-000000000001');
insert into profiles(id,display_name,role,organisation_id) values
 ('ad200000-0000-0000-0000-000000000001','Admin 20','admin','00000000-0000-0000-0000-0000000000aa'),
 ('a2000000-0000-0000-0000-000000000001','Parent 20','parent','00000000-0000-0000-0000-0000000000aa'),
 ('c2000000-0000-0000-0000-000000000001','Teacher 20','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('c2000000-0000-0000-0000-000000000002','Parent who teaches 20','parent','00000000-0000-0000-0000-0000000000aa'),
 ('d2000000-0000-0000-0000-000000000001','Learner 20','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f2000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family 20');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f2000000-0000-0000-0000-000000000000','a2000000-0000-0000-0000-000000000001','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('52000000-0000-0000-0000-000000000001','f2000000-0000-0000-0000-000000000000','L20','d2000000-0000-0000-0000-000000000001');
insert into teacher_assignments values ('c2000000-0000-0000-0000-000000000002','52000000-0000-0000-0000-000000000001');

begin; select set_config('request.jwt.claim.sub','ad200000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into announcements(title,body,audience,show_until) values
 ('To families','Term starts Monday.','families',null),
 ('To teachers','Planning day Friday.','teachers',null),
 ('To everyone','Closed for Quaid Day.','everyone',null),
 ('Old news','This has ended.','everyone','2020-01-01');
select zt('The admin posts announcements and sees all of them, expired ones too', (select count(*) from announcements)=4);
select zt('The admin is recorded as the writer', (select count(*) from announcements where created_by='ad200000-0000-0000-0000-000000000001')=4);
commit;

begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent sees the family and everyone notices, not expired ones', (select string_agg(title, ',' order by title) from announcements)='To everyone,To families');
select zt_blocked('A parent cannot post an announcement', $q$insert into announcements(title,body,audience) values ('Mine','Hi','everyone')$q$);
select zt_blocked('A parent cannot change an announcement', $q$update announcements set title='Changed'$q$);
select zt_blocked('A parent cannot remove an announcement', $q$delete from announcements$q$);
commit;

begin; select set_config('request.jwt.claim.sub','c2000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A teacher login sees the teacher and everyone notices', (select string_agg(title, ',' order by title) from announcements)='To everyone,To teachers');
commit;

begin; select set_config('request.jwt.claim.sub','c2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Someone linked as a learner''s teacher counts as a teacher', (select string_agg(title, ',' order by title) from announcements)='To everyone,To teachers');
commit;

begin; select set_config('request.jwt.claim.sub','d2000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A child sees no announcements', (select count(*) from announcements)=0);
commit;

begin; set local role anon;
select zt('Someone signed out sees no announcements', (select count(*) from announcements)=0);
commit;

delete from announcements;
delete from teacher_assignments where teacher_profile_id='c2000000-0000-0000-0000-000000000002';
delete from students where id='52000000-0000-0000-0000-000000000001';
delete from family_members where family_id='f2000000-0000-0000-0000-000000000000';
delete from family_groups where id='f2000000-0000-0000-0000-000000000000';
delete from profiles where id in ('ad200000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000002','d2000000-0000-0000-0000-000000000001');
delete from auth.users where id in ('ad200000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000001','c2000000-0000-0000-0000-000000000002','d2000000-0000-0000-0000-000000000001');
