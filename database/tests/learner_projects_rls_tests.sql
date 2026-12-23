-- Tests for 031 (learner projects and portfolio). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1.
\set QUIET on
insert into auth.users(id) values
 ('a0310000-0000-0000-0000-000000000001'),('a0310000-0000-0000-0000-000000000002'),('a0310000-0000-0000-0000-000000000003'),('a0310000-0000-0000-0000-000000000004'),('a0310000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0310000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0310000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0310000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0310000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0310000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0310000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0310000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0310000-0000-0000-0000-00000000000a','a0310000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0310000-0000-0000-0000-00000000000b','a0310000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50310000-0000-0000-0000-000000000001','f0310000-0000-0000-0000-00000000000a','P1','a0310000-0000-0000-0000-000000000004'),
 ('50310000-0000-0000-0000-000000000002','f0310000-0000-0000-0000-00000000000a','P2','a0310000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0310000-0000-0000-0000-000000000003','50310000-0000-0000-0000-000000000001');

-- The child saves a project.
begin; select set_config('request.jwt.claim.sub','a0310000-0000-0000-0000-000000000004',true); set local role authenticated;
insert into learner_projects(id,student_id,kind,title,body,link,created_by,created_at) values
 ('c0310000-0000-0000-0000-000000000001','50310000-0000-0000-0000-000000000001','science','Growing beans','Day 1: planted','https://example.org/beans','a0310000-0000-0000-0000-000000000001','2020-01-01');
select zt('A learner saves her own project, stamped by the database as hers', (select created_by='a0310000-0000-0000-0000-000000000004' and created_at > now() - interval '1 hour' from learner_projects where id='c0310000-0000-0000-0000-000000000001'));
update learner_projects set body='Day 2: a shoot!', in_portfolio=true where id='c0310000-0000-0000-0000-000000000001';
select zt('She can add to it and put it in her portfolio', (select body='Day 2: a shoot!' and in_portfolio from learner_projects where id='c0310000-0000-0000-0000-000000000001'));
select zt_blocked('Only https links are kept', $q$update learner_projects set link='javascript:alert(1)' where id='c0310000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A project cannot be moved to another learner', $q$update learner_projects set student_id='50310000-0000-0000-0000-000000000002' where id='c0310000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A project is never deleted (it can be put away)', $q$delete from learner_projects where id='c0310000-0000-0000-0000-000000000001'$q$);
select zt_blocked('She cannot save a project as her sister', $q$insert into learner_projects(student_id,title) values ('50310000-0000-0000-0000-000000000002','x')$q$);
select zt_blocked('A learner cannot write a comment', $q$insert into project_comments(project_id,body) values ('c0310000-0000-0000-0000-000000000001','x')$q$);
commit;

-- The teacher comments.
begin; select set_config('request.jwt.claim.sub','a0310000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads her projects', (select count(*) from learner_projects)=1);
insert into project_comments(id,project_id,body,student_id,author_name) values ('d0310000-0000-0000-0000-000000000001','c0310000-0000-0000-0000-000000000001','Lovely careful notes!','50310000-0000-0000-0000-000000000002','Someone else');
select zt('A comment is stamped with its real author and the project''s learner', (select author_id='a0310000-0000-0000-0000-000000000003' and author_name='Teacher W' and student_id='50310000-0000-0000-0000-000000000001' from project_comments where id='d0310000-0000-0000-0000-000000000001'));
select zt_blocked('A comment cannot be edited', $q$update project_comments set body='x' where id='d0310000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The teacher cannot change the child''s project', $q$update learner_projects set title='x' where id='c0310000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The teacher cannot add a project for the child', $q$insert into learner_projects(student_id,title) values ('50310000-0000-0000-0000-000000000001','x')$q$);
commit;
select zt('Projects and comments are in the change log', (select count(distinct table_name) from audit_log where table_name in ('learner_projects','project_comments') and student_id='50310000-0000-0000-0000-000000000001')=2);

begin; select set_config('request.jwt.claim.sub','a0310000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads the project and the comment', (select count(*) from learner_projects)=1 and (select count(*) from project_comments)=1);
select zt_blocked('The parent cannot comment (only the teacher)', $q$insert into project_comments(project_id,body) values ('c0310000-0000-0000-0000-000000000001','x')$q$);
select zt_blocked('The parent cannot change the child''s project', $q$update learner_projects set title='x' where id='c0310000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0310000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('A sibling reads none of it', (select count(*) from learner_projects)+(select count(*) from project_comments)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0310000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none of it', (select count(*) from learner_projects)+(select count(*) from project_comments)=0);
select zt_blocked('Another family cannot comment', $q$insert into project_comments(project_id,body) values ('c0310000-0000-0000-0000-000000000001','x')$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from learner_projects$q$);
rollback;
select zt('The family export includes projects and comments', (select jsonb_array_length(zivora_export_family('f0310000-0000-0000-0000-00000000000a')->'learner_projects')=1 and jsonb_array_length(zivora_export_family('f0310000-0000-0000-0000-00000000000a')->'project_comments')=1));

update students set profile_id=null where id='50310000-0000-0000-0000-000000000001';
delete from profiles where id='a0310000-0000-0000-0000-000000000004';
select zt('Removing the child''s login keeps her project, with no creator', (select count(*) from learner_projects where student_id='50310000-0000-0000-0000-000000000001' and created_by is null)=1);
delete from learner_projects where student_id::text like '50310000-%';
delete from teacher_assignments where student_id::text like '50310000-%';
delete from students where id::text like '50310000-%';
delete from family_members where family_id::text like 'f0310000-%';
delete from family_groups where id::text like 'f0310000-%';
delete from profiles where id::text like 'a0310000-%';
