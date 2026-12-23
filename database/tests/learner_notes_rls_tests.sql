-- Tests for 032 (teacher notes for learners). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1.
\set QUIET on
insert into auth.users(id) values
 ('a0320000-0000-0000-0000-000000000001'),('a0320000-0000-0000-0000-000000000002'),('a0320000-0000-0000-0000-000000000003'),('a0320000-0000-0000-0000-000000000004'),('a0320000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0320000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0320000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0320000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0320000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0320000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0320000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0320000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0320000-0000-0000-0000-00000000000a','a0320000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0320000-0000-0000-0000-00000000000b','a0320000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50320000-0000-0000-0000-000000000001','f0320000-0000-0000-0000-00000000000a','P1','a0320000-0000-0000-0000-000000000004'),
 ('50320000-0000-0000-0000-000000000002','f0320000-0000-0000-0000-00000000000a','P2','a0320000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0320000-0000-0000-0000-000000000003','50320000-0000-0000-0000-000000000001');


begin; select set_config('request.jwt.claim.sub','a0320000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into learner_notes(id,student_id,kind,body,subject,due_on,author_name,done_at) values
 ('c0320000-0000-0000-0000-000000000001','50320000-0000-0000-0000-000000000001','task','Read one page of your story book aloud','English',current_date + 2,'Someone else',now()),
 ('c0320000-0000-0000-0000-000000000002','50320000-0000-0000-0000-000000000001','note','Brilliant thinking in your bean project!',null,null,null,null);
select zt('The teacher writes a note and a task, stamped with the real author and not yet done', (select bool_and(author_id='a0320000-0000-0000-0000-000000000003' and author_name='Teacher W' and done_at is null and not withdrawn) from learner_notes where student_id='50320000-0000-0000-0000-000000000001'));
select zt_blocked('A note can''t have a due date', $q$insert into learner_notes(student_id,kind,body,due_on) values ('50320000-0000-0000-0000-000000000001','note','x',current_date)$q$);
select zt_blocked('The teacher can''t change the words', $q$update learner_notes set body='changed' where id='c0320000-0000-0000-0000-000000000002'$q$);
select zt_blocked('The teacher can''t tick the child''s task', $q$update learner_notes set done_at=now() where id='c0320000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A note is never deleted', $q$delete from learner_notes where id='c0320000-0000-0000-0000-000000000002'$q$);
select zt_blocked('No note for a learner the teacher doesn''t teach', $q$insert into learner_notes(student_id,body) values ('50320000-0000-0000-0000-000000000002','x')$q$);
commit;

begin; select set_config('request.jwt.claim.sub','a0320000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The learner reads her note and task', (select count(*) from learner_notes)=2);
update learner_notes set done_at='2000-01-01' where id='c0320000-0000-0000-0000-000000000001';
select zt('She ticks her task; the database sets when', (select done_at > now() - interval '1 hour' from learner_notes where id='c0320000-0000-0000-0000-000000000001'));
select zt_blocked('She can''t tick a plain note', $q$update learner_notes set done_at=now() where id='c0320000-0000-0000-0000-000000000002'$q$);
select zt_blocked('She can''t take a note back', $q$update learner_notes set withdrawn=true where id='c0320000-0000-0000-0000-000000000002'$q$);
select zt_blocked('She can''t write a note to anyone', $q$insert into learner_notes(student_id,body) values ('50320000-0000-0000-0000-000000000001','hi')$q$);
select zt_blocked('She can''t change the words', $q$update learner_notes set body='x' where id='c0320000-0000-0000-0000-000000000001'$q$);
commit;

begin; select set_config('request.jwt.claim.sub','a0320000-0000-0000-0000-000000000003',true); set local role authenticated;
update learner_notes set withdrawn=true where id='c0320000-0000-0000-0000-000000000002';
select zt('The teacher can take a note back', (select withdrawn from learner_notes where id='c0320000-0000-0000-0000-000000000002'));
commit;
select zt('Notes are in the change log', (select count(*) from audit_log where table_name='learner_notes' and student_id='50320000-0000-0000-0000-000000000001')>=3);

begin; select set_config('request.jwt.claim.sub','a0320000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads the notes', (select count(*) from learner_notes)=2);
select zt_blocked('The parent can''t write a note', $q$insert into learner_notes(student_id,body) values ('50320000-0000-0000-0000-000000000001','x')$q$);
select zt_blocked('The parent can''t tick the task', $q$update learner_notes set done_at=null where id='c0320000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0320000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('A sibling reads none of them', (select count(*) from learner_notes)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0320000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none of them', (select count(*) from learner_notes)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from learner_notes$q$);
rollback;
select zt('The family export includes the notes', (select jsonb_array_length(zivora_export_family('f0320000-0000-0000-0000-00000000000a')->'learner_notes')=2));

delete from teacher_assignments where student_id::text like '50320000-%';
delete from profiles where id='a0320000-0000-0000-0000-000000000003';
select zt('Removing the teacher''s account keeps the notes, with their name', (select count(*) from learner_notes where author_id is null and author_name='Teacher W')=2);
delete from learner_notes where student_id::text like '50320000-%';
delete from teacher_assignments where student_id::text like '50320000-%';
delete from students where id::text like '50320000-%';
delete from family_members where family_id::text like 'f0320000-%';
delete from family_groups where id::text like 'f0320000-%';
delete from profiles where id::text like 'a0320000-%';
