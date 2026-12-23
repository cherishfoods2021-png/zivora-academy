-- Tests for 036 (project photos). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1.
\set QUIET on
insert into auth.users(id) values
 ('a0360000-0000-0000-0000-000000000001'),('a0360000-0000-0000-0000-000000000002'),('a0360000-0000-0000-0000-000000000003'),('a0360000-0000-0000-0000-000000000004'),('a0360000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0360000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0360000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0360000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0360000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0360000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0360000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0360000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0360000-0000-0000-0000-00000000000a','a0360000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0360000-0000-0000-0000-00000000000b','a0360000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50360000-0000-0000-0000-000000000001','f0360000-0000-0000-0000-00000000000a','P1','a0360000-0000-0000-0000-000000000004'),
 ('50360000-0000-0000-0000-000000000002','f0360000-0000-0000-0000-00000000000a','P2','a0360000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0360000-0000-0000-0000-000000000003','50360000-0000-0000-0000-000000000001');

begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000004',true); set local role authenticated;
insert into learner_projects(id,student_id,title) values ('c0360000-0000-0000-0000-000000000001','50360000-0000-0000-0000-000000000001','My volcano');
commit;
-- The server (service key) stores the photo's row.
insert into project_photos(id,project_id,student_id,storage_path,bytes) values ('d0360000-0000-0000-0000-000000000001','c0360000-0000-0000-0000-000000000001','50360000-0000-0000-0000-000000000001','50360000-0000-0000-0000-000000000001/c0360000-0000-0000-0000-000000000001/1.jpg',1000);

begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads her own photo', (select count(*) from project_photos)=1);
select zt_blocked('The child cannot add a photo row herself (only the server does, after checking the file)', $q$insert into project_photos(project_id,student_id,storage_path,bytes) values ('c0360000-0000-0000-0000-000000000001','50360000-0000-0000-0000-000000000001','x/y/z.jpg',10)$q$);
select zt_blocked('The child cannot point a photo at another file', $q$update project_photos set storage_path='elsewhere.jpg'$q$);
select zt_blocked('A photo row is never deleted', $q$delete from project_photos$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('Her teacher reads the photo', (select count(*) from project_photos)=1);
rollback;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Her parent reads the photo', (select count(*) from project_photos)=1);
select zt_blocked('Her parent cannot add a photo row', $q$insert into project_photos(project_id,student_id,storage_path,bytes) values ('c0360000-0000-0000-0000-000000000001','50360000-0000-0000-0000-000000000001','x/y/z.jpg',10)$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('A sibling reads none', (select count(*) from project_photos)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none', (select count(*) from project_photos)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from project_photos$q$);
rollback;
select zt('Photos are in the change log and the family export', (select count(*) from audit_log where table_name='project_photos' and student_id='50360000-0000-0000-0000-000000000001')=1
  and jsonb_array_length(zivora_export_family('f0360000-0000-0000-0000-00000000000a')->'project_photos')=1);

delete from learner_projects where student_id::text like '50360000-%';
delete from teacher_assignments where student_id::text like '50360000-%';
delete from students where id::text like '50360000-%';
delete from family_members where family_id::text like 'f0360000-%';
delete from family_groups where id::text like 'f0360000-%';
delete from profiles where id::text like 'a0360000-%';
