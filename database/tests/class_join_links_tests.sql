-- Tests for 043 (a join link for an online class). Own seed.
\set QUIET on
insert into auth.users(id) values ('ad430000-0000-0000-0000-000000000001'),('a4300000-0000-0000-0000-000000000001'),('b4300000-0000-0000-0000-000000000001');
insert into profiles(id,display_name,role,organisation_id,admin_level) values
 ('ad430000-0000-0000-0000-000000000001','Admin 43','admin','00000000-0000-0000-0000-0000000000aa','owner');
insert into profiles(id,display_name,role,organisation_id) values
 ('a4300000-0000-0000-0000-000000000001','Parent J','parent','00000000-0000-0000-0000-0000000000aa'),
 ('b4300000-0000-0000-0000-000000000001','Parent K','parent','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f4300000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family J'),
 ('f4300000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family K');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f4300000-0000-0000-0000-00000000000a','a4300000-0000-0000-0000-000000000001','parent','guardian'),
 ('f4300000-0000-0000-0000-00000000000b','b4300000-0000-0000-0000-000000000001','parent','guardian');
insert into students(id,family_id,display_name) values ('54300000-0000-0000-0000-000000000001','f4300000-0000-0000-0000-00000000000a','J1');

begin; select set_config('request.jwt.claim.sub','ad430000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into class_groups(id,name) values ('9c430000-0000-0000-0000-000000000001','Quran together');
insert into class_group_members(group_id,student_id) values ('9c430000-0000-0000-0000-000000000001','54300000-0000-0000-0000-000000000001');
update class_groups set join_url='https://us05web.zoom.us/j/1234567890?pwd=AbC.1' where id='9c430000-0000-0000-0000-000000000001';
select zt('The admin sets a Zoom join link for a class', (select join_url like 'https://us05web.zoom.us/%' from class_groups where id='9c430000-0000-0000-0000-000000000001'));
update class_groups set join_url='https://meet.google.com/abc-defg-hij' where id='9c430000-0000-0000-0000-000000000001';
select zt('The admin changes it to a Google Meet link', (select join_url='https://meet.google.com/abc-defg-hij' from class_groups where id='9c430000-0000-0000-0000-000000000001'));
select zt_blocked('A link that is not https is refused', $q$update class_groups set join_url='http://zoom.us/j/1' where id='9c430000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A link to another site is refused', $q$update class_groups set join_url='https://example.com/j/1' where id='9c430000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A look-alike of Zoom is refused', $q$update class_groups set join_url='https://zoom.us.example.com/j/1' where id='9c430000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A look-alike of Meet is refused', $q$update class_groups set join_url='https://meet.google.com.example.com/x' where id='9c430000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A script link is refused', $q$update class_groups set join_url='javascript:alert(1)' where id='9c430000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A link with spaces or quotes is refused', $q$update class_groups set join_url='https://meet.google.com/a b"c' where id='9c430000-0000-0000-0000-000000000001'$q$);
update class_groups set join_url=null where id='9c430000-0000-0000-0000-000000000001';
select zt('The admin can take the link off', (select join_url is null from class_groups where id='9c430000-0000-0000-0000-000000000001'));
update class_groups set join_url='https://meet.google.com/abc-defg-hij' where id='9c430000-0000-0000-0000-000000000001';
-- 044: the days its Join button shows.
select zt('A class has no Join days until the admin sets them', (select join_days='{}' from class_groups where id='9c430000-0000-0000-0000-000000000001'));
update class_groups set join_days='{1,3,5}' where id='9c430000-0000-0000-0000-000000000001';
select zt('The admin sets the class''s Join days', (select join_days='{1,3,5}'::smallint[] from class_groups where id='9c430000-0000-0000-0000-000000000001'));
select zt_blocked('A day that isn''t Monday to Sunday is refused', $q$update class_groups set join_days='{0,8}' where id='9c430000-0000-0000-0000-000000000001'$q$);
commit;

begin; select set_config('request.jwt.claim.sub','a4300000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads the link of their child''s class', (select join_url from class_groups)='https://meet.google.com/abc-defg-hij');
select zt_blocked('The parent cannot change the link', $q$update class_groups set join_url='https://meet.google.com/zzz-zzzz-zzz' where id='9c430000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The parent cannot change the Join days', $q$update class_groups set join_days='{1,2,3,4,5,6,7}' where id='9c430000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','b4300000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Another family reads no link', (select count(*) from class_groups where join_url is not null)=0);
rollback;

delete from class_groups where id='9c430000-0000-0000-0000-000000000001';
delete from students where id::text like '54300000-%';
delete from family_members where family_id::text like 'f4300000-%';
delete from family_groups where id::text like 'f4300000-%';
delete from profiles where id::text like 'a4300000-%' or id::text like 'b4300000-%' or id::text like 'ad430000-%';
