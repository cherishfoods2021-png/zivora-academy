-- Tests for 024 (messages between a family and the learner's teacher).
-- Own seed: Family M = Parent M (…01), learner M1 (signed in as …02), M2;
-- Teacher T (…03) teaches M1; Family N = Parent N (…04); an admin (…05);
-- Teacher U (…06) teaches no one here.
\set QUIET on
insert into auth.users(id) values
 ('a0240000-0000-0000-0000-000000000001'),('a0240000-0000-0000-0000-000000000002'),
 ('a0240000-0000-0000-0000-000000000003'),('a0240000-0000-0000-0000-000000000004'),
 ('a0240000-0000-0000-0000-000000000005'),('a0240000-0000-0000-0000-000000000006');
insert into profiles(id,display_name,role,admin_level,organisation_id) values
 ('a0240000-0000-0000-0000-000000000001','Parent M','parent',null,'00000000-0000-0000-0000-0000000000aa'),
 ('a0240000-0000-0000-0000-000000000002','Learner M1','student',null,'00000000-0000-0000-0000-0000000000aa'),
 ('a0240000-0000-0000-0000-000000000003','Teacher T','teacher',null,'00000000-0000-0000-0000-0000000000aa'),
 ('a0240000-0000-0000-0000-000000000004','Parent N','parent',null,'00000000-0000-0000-0000-0000000000aa'),
 ('a0240000-0000-0000-0000-000000000005','Admin 24','admin','academic','00000000-0000-0000-0000-0000000000aa'),
 ('a0240000-0000-0000-0000-000000000006','Teacher U','teacher',null,'00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0240000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family M'),
 ('f0240000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family N');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0240000-0000-0000-0000-00000000000a','a0240000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0240000-0000-0000-0000-00000000000b','a0240000-0000-0000-0000-000000000004','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50240000-0000-0000-0000-000000000001','f0240000-0000-0000-0000-00000000000a','M1','a0240000-0000-0000-0000-000000000002'),
 ('50240000-0000-0000-0000-000000000002','f0240000-0000-0000-0000-00000000000a','M2',null);
insert into teacher_assignments values ('a0240000-0000-0000-0000-000000000003','50240000-0000-0000-0000-000000000001');

begin; select set_config('request.jwt.claim.sub','a0240000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into family_messages(student_id,body,author_id,author_name,author_role) values ('50240000-0000-0000-0000-000000000001','How is M1 doing with fractions?','a0240000-0000-0000-0000-000000000003','Pretend teacher','teacher');
select zt('A parent writes to their child''s teacher, and the database records who wrote it, not the browser',
  (select author_id::text || '|' || author_name || '|' || author_role from family_messages where body like 'How is M1%')='a0240000-0000-0000-0000-000000000001|Parent M|parent');
insert into family_messages(student_id,kind,body) values ('50240000-0000-0000-0000-000000000001','meeting_request','Could we talk on Friday?');
select zt('A parent can ask for a meeting', (select count(*) from family_messages where kind='meeting_request')=1);
select zt_blocked('A parent cannot write about another family''s child', $q$insert into family_messages(student_id,body) values ((select id from students where display_name='B1' limit 1),'x')$q$);
select zt_blocked('A message cannot be edited', $q$update family_messages set body='changed' where body like 'How is M1%'$q$);
select zt_blocked('A message cannot be deleted', $q$delete from family_messages where body like 'How is M1%'$q$);
select zt_blocked('A message must say something', $q$insert into family_messages(student_id,body) values ('50240000-0000-0000-0000-000000000001','   ')$q$);
select zt_blocked('Only a message or a meeting request', $q$insert into family_messages(student_id,kind,body) values ('50240000-0000-0000-0000-000000000001','grade_change','x')$q$);
commit;

begin; select set_config('request.jwt.claim.sub','a0240000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The assigned teacher reads the family''s messages', (select count(*) from family_messages where student_id='50240000-0000-0000-0000-000000000001')=2);
insert into family_messages(student_id,body) values ('50240000-0000-0000-0000-000000000001','Fractions are going well.');
select zt('The teacher replies, marked as the teacher', (select author_role from family_messages where body='Fractions are going well.')='teacher');
select zt_blocked('The teacher cannot write about a learner they do not teach', $q$insert into family_messages(student_id,body) values ('50240000-0000-0000-0000-000000000002','x')$q$);
commit;

begin; select set_config('request.jwt.claim.sub','a0240000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('Another family reads none of them', (select count(*) from family_messages where student_id::text like '50240000-%')=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0240000-0000-0000-0000-000000000006',true); set local role authenticated;
select zt('A teacher who does not teach the learner reads none', (select count(*) from family_messages where student_id::text like '50240000-%')=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0240000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('The child reads none of the messages about them', (select count(*) from family_messages)=0);
select zt_blocked('The child cannot write one', $q$insert into family_messages(student_id,body) values ('50240000-0000-0000-0000-000000000001','x')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0240000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('The academy admin reads none of them', (select count(*) from family_messages where student_id::text like '50240000-%')=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select * from family_messages$q$);
rollback;
select zt('The family export includes the messages', jsonb_array_length(public.zivora_export_family('f0240000-0000-0000-0000-00000000000a') -> 'family_messages')=3);

delete from family_messages where student_id::text like '50240000-%';
delete from teacher_assignments where student_id::text like '50240000-%';
delete from students where id::text like '50240000-%';
delete from family_members where family_id::text like 'f0240000-%';
delete from family_groups where id::text like 'f0240000-%';
delete from profiles where id::text like 'a0240000-%';
