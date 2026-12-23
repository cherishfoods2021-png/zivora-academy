-- Tests for 029 (the teaching resource library). Own seed.
-- Parent R (…01) in Family R with learner R1 (own login …04); Parent S (…02) in Family S with learner S1;
-- Teacher V (…03) teaches R1; Teacher W (…05) teaches S1 only.
\set QUIET on
insert into auth.users(id) values
 ('a0290000-0000-0000-0000-000000000001'),('a0290000-0000-0000-0000-000000000002'),('a0290000-0000-0000-0000-000000000003'),
 ('a0290000-0000-0000-0000-000000000004'),('a0290000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0290000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0290000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0290000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0290000-0000-0000-0000-000000000004','R1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0290000-0000-0000-0000-000000000005','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0290000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0290000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0290000-0000-0000-0000-00000000000a','a0290000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0290000-0000-0000-0000-00000000000b','a0290000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50290000-0000-0000-0000-000000000001','f0290000-0000-0000-0000-00000000000a','R1','a0290000-0000-0000-0000-000000000004'),
 ('50290000-0000-0000-0000-000000000002','f0290000-0000-0000-0000-00000000000b','S1',null);
insert into teacher_assignments values ('a0290000-0000-0000-0000-000000000003','50290000-0000-0000-0000-000000000001'),
                                       ('a0290000-0000-0000-0000-000000000005','50290000-0000-0000-0000-000000000002');

begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into teaching_resources(id,title,kind,subject,skill,description,url) values
 ('b0290000-0000-0000-0000-000000000001','Halves with paper strips','worksheet','Mathematics','Halves','Fold and colour','https://example.org/halves');
select zt('A teacher adds a resource, stamped with who added it', (select created_by='a0290000-0000-0000-0000-000000000003' and created_by_name='Teacher V' and archived_at is null from teaching_resources where id='b0290000-0000-0000-0000-000000000001'));
select zt_blocked('A teacher cannot attach a file path from the browser', $q$insert into teaching_resources(title,kind,subject,file_path) values ('x','worksheet','Mathematics','b0290000-0000-0000-0000-000000000001/a.pdf')$q$);
select zt_blocked('A teacher cannot change the file of a resource', $q$update teaching_resources set file_path='b0290000-0000-0000-0000-000000000001/x.pdf' where id='b0290000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Links must be https', $q$insert into teaching_resources(title,kind,subject,url) values ('x','link','Mathematics','javascript:alert(1)')$q$);
select zt_blocked('Only the listed kinds', $q$insert into teaching_resources(title,kind,subject) values ('x','exam','Mathematics')$q$);
select zt_blocked('Who added it stays as first written', $q$update teaching_resources set created_by='a0290000-0000-0000-0000-000000000005' where id='b0290000-0000-0000-0000-000000000001'$q$);
insert into resource_shares(resource_id,student_id,note) values ('b0290000-0000-0000-0000-000000000001','50290000-0000-0000-0000-000000000001','Try page one first');
select zt('The teacher shares it with a learner they teach, stamped with who shared it', (select shared_by='a0290000-0000-0000-0000-000000000003' from resource_shares where resource_id='b0290000-0000-0000-0000-000000000001'));
select zt_blocked('A teacher cannot share with a learner they do not teach', $q$insert into resource_shares(resource_id,student_id) values ('b0290000-0000-0000-0000-000000000001','50290000-0000-0000-0000-000000000002')$q$);
commit;
select zt('Resources and shares are in the change log', (select count(distinct table_name) from audit_log where table_name in ('teaching_resources','resource_shares'))=2);

begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('Another teacher reads the whole library', (select count(*) from teaching_resources where id='b0290000-0000-0000-0000-000000000001')=1);
select zt('Another teacher does not see shares with a learner they do not teach', (select count(*) from resource_shares where student_id='50290000-0000-0000-0000-000000000001')=0);
update teaching_resources set title='Changed' where id='b0290000-0000-0000-0000-000000000001';
select zt('Another teacher cannot change a resource they did not add', (select title from teaching_resources where id='b0290000-0000-0000-0000-000000000001')='Halves with paper strips');
insert into resource_shares(resource_id,student_id) values ('b0290000-0000-0000-0000-000000000001','50290000-0000-0000-0000-000000000002');
select zt('Another teacher can share a library resource with their own learner', (select count(*) from resource_shares where student_id='50290000-0000-0000-0000-000000000002')=1);
rollback;

begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads what was shared with their child, and that resource', (select count(*) from resource_shares)=1 and (select count(*) from teaching_resources)=1);
select zt_blocked('The parent cannot add a resource', $q$insert into teaching_resources(title,kind,subject) values ('x','worksheet','Mathematics')$q$);
select zt_blocked('The parent cannot share a resource', $q$insert into resource_shares(resource_id,student_id) values ('b0290000-0000-0000-0000-000000000001','50290000-0000-0000-0000-000000000001')$q$);
delete from resource_shares;
rollback;
select zt('The parent cannot remove a share', (select count(*) from resource_shares where student_id='50290000-0000-0000-0000-000000000001')=1);
begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads what was shared with them', (select count(*) from resource_shares)=1 and (select count(*) from teaching_resources)=1);
select zt_blocked('The child cannot add a resource', $q$insert into teaching_resources(title,kind,subject) values ('x','worksheet','Mathematics')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none of it', (select count(*) from resource_shares)+(select count(*) from teaching_resources)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from teaching_resources$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000003',true); set local role authenticated;
update teaching_resources set archived_at=now() where id='b0290000-0000-0000-0000-000000000001';
select zt_blocked('An archived resource cannot be shared again', $q$insert into resource_shares(resource_id,student_id) values ('b0290000-0000-0000-0000-000000000001','50290000-0000-0000-0000-000000000001')$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Once archived, the family no longer sees the resource', (select count(*) from teaching_resources)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0290000-0000-0000-0000-000000000003',true); set local role authenticated;
delete from resource_shares where student_id='50290000-0000-0000-0000-000000000001';
commit;
select zt('The teacher unshares it', (select count(*) from resource_shares where student_id='50290000-0000-0000-0000-000000000001')=0);

delete from teaching_resources where id::text like 'b0290000-%';
delete from teacher_assignments where student_id::text like '50290000-%';
