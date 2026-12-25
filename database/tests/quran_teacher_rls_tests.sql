-- Tests for 045 (a Quran-only teacher). Own seed.
-- Admin …a1; Parent P …01 (Family P: learners P1 with login …04, P2); Parent Q …02 (Family Q: learner Q1);
-- Quran teacher T …03 teaches Quran to P1 and P2 only; full teacher W …05 teaches P1.
\set QUIET on
insert into auth.users(id) values
 ('a0450000-0000-0000-0000-0000000000a1'),('a0450000-0000-0000-0000-000000000001'),('a0450000-0000-0000-0000-000000000002'),
 ('a0450000-0000-0000-0000-000000000003'),('a0450000-0000-0000-0000-000000000004'),('a0450000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id,admin_level) values
 ('a0450000-0000-0000-0000-0000000000a1','Admin 45','admin','00000000-0000-0000-0000-0000000000aa','owner');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0450000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0450000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0450000-0000-0000-0000-000000000003','Quran Teacher T','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0450000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0450000-0000-0000-0000-000000000005','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0450000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0450000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0450000-0000-0000-0000-00000000000a','a0450000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0450000-0000-0000-0000-00000000000b','a0450000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id,date_of_birth,learning_notes) values
 ('50450000-0000-0000-0000-000000000001','f0450000-0000-0000-0000-00000000000a','P1','a0450000-0000-0000-0000-000000000004','2019-01-01','private note'),
 ('50450000-0000-0000-0000-000000000002','f0450000-0000-0000-0000-00000000000a','P2',null,'2017-01-01',null),
 ('50450000-0000-0000-0000-000000000003','f0450000-0000-0000-0000-00000000000b','Q1',null,null,null);
insert into teacher_assignments values ('a0450000-0000-0000-0000-000000000005','50450000-0000-0000-0000-000000000001');
-- Records the Quran teacher must never see.
insert into learner_notes(student_id,kind,body,subject) values ('50450000-0000-0000-0000-000000000001','note','Great maths today','Mathematics');

-- The admin links the Quran teacher.
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-0000000000a1',true); set local role authenticated;
insert into quran_teachers(teacher_profile_id,student_id) values
 ('a0450000-0000-0000-0000-000000000003','50450000-0000-0000-0000-000000000001'),('a0450000-0000-0000-0000-000000000003','50450000-0000-0000-0000-000000000002');
select zt('The admin makes the teacher Quran teacher of P1 and P2', (select count(*) from quran_teachers where teacher_profile_id='a0450000-0000-0000-0000-000000000003')=2);
select zt_blocked('A learner''s own login cannot be a Quran teacher', $q$insert into quran_teachers values ('a0450000-0000-0000-0000-000000000004','50450000-0000-0000-0000-000000000002')$q$);
select zt_blocked('A parent account cannot be a Quran teacher', $q$insert into quran_teachers values ('a0450000-0000-0000-0000-000000000002','50450000-0000-0000-0000-000000000003')$q$);
commit;

-- The Quran teacher.
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('She gets only her learners'' first names', (select string_agg(display_name, ',' order by display_name) from zivora_quran_learners())='P1,P2');
select zt('She reads no learner records directly: no birth dates or notes', (select count(*) from students)=0);
select zt('She reads none of the other teachers'' notes', (select count(*) from learner_notes)=0);
select zt('She has no full teacher link', not zivora_is_teacher_of('50450000-0000-0000-0000-000000000001'));
insert into learner_notes(student_id,kind,body,subject,due_on) values ('50450000-0000-0000-0000-000000000001','task','Revise Surah An-Nas three times','Quran',(now() at time zone 'Asia/Karachi')::date + 2);
insert into learner_notes(student_id,kind,body,subject) values ('50450000-0000-0000-0000-000000000002','note','Lovely clear recitation today','Quran');
select zt('She sends a Quran task and a Quran note, stamped as hers', (select count(*) from learner_notes where author_id='a0450000-0000-0000-0000-000000000003' and author_name='Quran Teacher T')=2);
select zt_blocked('She cannot send a note in another subject', $q$insert into learner_notes(student_id,kind,body,subject) values ('50450000-0000-0000-0000-000000000001','note','x','Mathematics')$q$);
select zt_blocked('She cannot send a note with no subject', $q$insert into learner_notes(student_id,kind,body) values ('50450000-0000-0000-0000-000000000001','note','x')$q$);
select zt_blocked('She cannot write to another family''s child', $q$insert into learner_notes(student_id,kind,body,subject) values ('50450000-0000-0000-0000-000000000003','note','x','Quran')$q$);
select zt_blocked('She cannot tick the child''s task', $q$update learner_notes set done_at=now() where author_id='a0450000-0000-0000-0000-000000000003' and kind='task'$q$);
update learner_notes set withdrawn=true where author_id='a0450000-0000-0000-0000-000000000003' and kind='note';
select zt('She takes back her own note', (select withdrawn from learner_notes where author_id='a0450000-0000-0000-0000-000000000003' and kind='note'));
insert into quran_notes(student_id,week_start,session,read_text,mistakes,next_target) values ('50450000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'reading','Qaida page 9','Heavy letters','Page 10');
insert into quran_memorised(student_id,kind,name) values ('50450000-0000-0000-0000-000000000002','surah','Al-Kawthar');
select zt('She writes the weekly Quran note and a surah learned by heart', (select count(*) from quran_notes)=1 and (select count(*) from quran_memorised)=1);
select zt_blocked('She cannot unlink herself or add learners', $q$insert into quran_teachers values ('a0450000-0000-0000-0000-000000000003','50450000-0000-0000-0000-000000000003')$q$);
commit;
select zt('The full teacher''s Mathematics note is unchanged and hidden from her', (select count(*) from learner_notes where subject='Mathematics' and not withdrawn)=1);

-- The child and the family see her notes; another family doesn't.
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads her Quran task on her home', (select count(*) from learner_notes where subject='Quran' and kind='task')=1);
update learner_notes set done_at=now() where subject='Quran' and kind='task';
select zt('The child ticks the Quran task', (select done_at is not null from learner_notes where subject='Quran' and kind='task'));
rollback;
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads the Quran teacher''s notes and who teaches Quran', (select count(*) from learner_notes where subject='Quran')=2 and (select count(*) from quran_teachers)=2);
select zt_blocked('The parent cannot add a Quran teacher', $q$insert into quran_teachers values ('a0450000-0000-0000-0000-000000000005','50450000-0000-0000-0000-000000000002')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family sees none of it', (select count(*) from quran_teachers)=0 and (select count(*) from learner_notes where subject='Quran')=0 and (select count(*) from zivora_quran_learners())=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from quran_teachers$q$);
rollback;

-- The admin sees her notes and can unlink her; then she sees nothing.
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-0000000000a1',true); set local role authenticated;
select zt('The admin reads the Quran teacher''s notes', (select count(*) from learner_notes where subject='Quran' and author_id='a0450000-0000-0000-0000-000000000003')=2);
delete from quran_teachers where teacher_profile_id='a0450000-0000-0000-0000-000000000003' and student_id='50450000-0000-0000-0000-000000000002';
commit;
begin; select set_config('request.jwt.claim.sub','a0450000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('Once unlinked from P2, she sees only P1', (select string_agg(display_name, ',') from zivora_quran_learners())='P1' and (select count(*) from quran_memorised)=0);
rollback;
select zt('The links are in the change log', (select count(*) from audit_log where table_name='quran_teachers' and student_id::text like '50450000-%')>=3);
select zt('The family export lists the Quran teacher link', (select jsonb_array_length(zivora_export_family('f0450000-0000-0000-0000-00000000000a')->'quran_teachers')=1));

delete from learner_notes where student_id::text like '50450000-%';
delete from quran_notes where student_id::text like '50450000-%';
delete from quran_memorised where student_id::text like '50450000-%';
delete from quran_teachers where student_id::text like '50450000-%';
delete from teacher_assignments where student_id::text like '50450000-%';
delete from students where id::text like '50450000-%';
delete from family_members where family_id::text like 'f0450000-%';
delete from family_groups where id::text like 'f0450000-%';
delete from profiles where id::text like 'a0450000-%';
