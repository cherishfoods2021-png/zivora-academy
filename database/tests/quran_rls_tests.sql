-- Tests for 042 (Quran progress). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1 only.
\set QUIET on
insert into auth.users(id) values
 ('a0420000-0000-0000-0000-000000000001'),('a0420000-0000-0000-0000-000000000002'),('a0420000-0000-0000-0000-000000000003'),('a0420000-0000-0000-0000-000000000004'),('a0420000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0420000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0420000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0420000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0420000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0420000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0420000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0420000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0420000-0000-0000-0000-00000000000a','a0420000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0420000-0000-0000-0000-00000000000b','a0420000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50420000-0000-0000-0000-000000000001','f0420000-0000-0000-0000-00000000000a','P1','a0420000-0000-0000-0000-000000000004'),
 ('50420000-0000-0000-0000-000000000002','f0420000-0000-0000-0000-00000000000a','P2','a0420000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0420000-0000-0000-0000-000000000003','50420000-0000-0000-0000-000000000001');

-- The parent writes this week's notes for both children.
begin; select set_config('request.jwt.claim.sub','a0420000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into quran_notes(id,student_id,week_start,session,read_text,mistakes,next_target,written_by_name) values
 ('c0420000-0000-0000-0000-000000000001','50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'reading','Qaida page 14','Mixing up seen and saad','Page 15','Someone else'),
 ('c0420000-0000-0000-0000-000000000002','50420000-0000-0000-0000-000000000002',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'together','Wudu steps and Dua before eating',null,'Dua after eating',null);
select zt('The parent writes a Quran note, stamped as theirs', (select written_by='a0420000-0000-0000-0000-000000000001' and written_by_name='Parent P' from quran_notes where id='c0420000-0000-0000-0000-000000000001'));
update quran_notes set mistakes='Mixing up seen and saad, and long vowels' where id='c0420000-0000-0000-0000-000000000001';
select zt('The parent corrects a note', (select mistakes like '%long vowels' from quran_notes where id='c0420000-0000-0000-0000-000000000001'));
select zt_blocked('No second note for the same child, week and session', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'reading','Again')$q$);
select zt_blocked('A week starts on a Monday', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date + 2,'family','x')$q$);
select zt_blocked('No notes for a future week', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date + 7,'family','x')$q$);
select zt_blocked('Only the three kinds of session', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'hifz','x')$q$);
select zt_blocked('An empty note is refused', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'family','  ')$q$);
select zt_blocked('A note cannot move to another week', $q$update quran_notes set week_start=week_start - 7 where id='c0420000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Quran notes are never deleted', $q$delete from quran_notes where id='c0420000-0000-0000-0000-000000000001'$q$);
insert into quran_memorised(id,student_id,kind,name,with_meaning) values
 ('d0420000-0000-0000-0000-000000000001','50420000-0000-0000-0000-000000000002','surah',' Al-Ikhlas ',true);
select zt('The parent adds a surah learned by heart, name tidied and stamped', (select name='Al-Ikhlas' and with_meaning and written_by='a0420000-0000-0000-0000-000000000001' from quran_memorised where id='d0420000-0000-0000-0000-000000000001'));
select zt_blocked('The same surah is not added twice', $q$insert into quran_memorised(student_id,kind,name) values ('50420000-0000-0000-0000-000000000002','surah','al-ikhlas')$q$);
select zt_blocked('Only surahs and duas', $q$insert into quran_memorised(student_id,kind,name) values ('50420000-0000-0000-0000-000000000002','poem','x')$q$);
select zt_blocked('Not learned on a day still to come', $q$insert into quran_memorised(student_id,kind,name,learned_on) values ('50420000-0000-0000-0000-000000000002','dua','Dua for parents',(now() at time zone 'Asia/Karachi')::date + 3)$q$);
commit;
select zt('Quran changes are in the change log', (select count(*) from audit_log where table_name='quran_notes' and student_id='50420000-0000-0000-0000-000000000001')>=2);

-- The teacher writes for the learner they teach, and only for them.
begin; select set_config('request.jwt.claim.sub','a0420000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads only the notes of the learner they teach', (select count(*) from quran_notes)=1 and (select count(*) from quran_memorised)=0);
insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date - 7,'reading','Qaida page 13');
select zt('The teacher writes a note for their learner, stamped as theirs', (select written_by_name='Teacher W' from quran_notes where week_start=date_trunc('week',(now() at time zone 'Asia/Karachi'))::date - 7));
select zt_blocked('No notes for a learner the teacher doesn''t teach', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000002',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'reading','x')$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','a0420000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads none of it', (select count(*) from quran_notes)=0 and (select count(*) from quran_memorised)=0);
select zt_blocked('The child cannot write a note', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'family','x')$q$);
select zt_blocked('The child cannot add a surah', $q$insert into quran_memorised(student_id,kind,name) values ('50420000-0000-0000-0000-000000000001','surah','An-Nas')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0420000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none of it', (select count(*) from quran_notes)=0 and (select count(*) from quran_memorised)=0);
select zt_blocked('Another family cannot write a note', $q$insert into quran_notes(student_id,week_start,session,read_text) values ('50420000-0000-0000-0000-000000000001',date_trunc('week',(now() at time zone 'Asia/Karachi'))::date,'family','x')$q$);
select zt_blocked('Another family cannot add a dua', $q$insert into quran_memorised(student_id,kind,name) values ('50420000-0000-0000-0000-000000000001','dua','x')$q$);
select zt_blocked('Another family cannot change a note', $q$update quran_notes set note='changed' where id='c0420000-0000-0000-0000-000000000001'$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from quran_notes$q$);
select zt_blocked('Someone signed out reads none of the surahs', $q$select 1/0 from quran_memorised$q$);
rollback;
select zt('The family export includes the Quran notes and surahs', (select jsonb_array_length(zivora_export_family('f0420000-0000-0000-0000-00000000000a')->'quran_notes')=2
  and jsonb_array_length(zivora_export_family('f0420000-0000-0000-0000-00000000000a')->'quran_memorised')=1));

delete from quran_notes where student_id::text like '50420000-%';
delete from quran_memorised where student_id::text like '50420000-%';
delete from teacher_assignments where student_id::text like '50420000-%';
delete from students where id::text like '50420000-%';
delete from family_members where family_id::text like 'f0420000-%';
delete from family_groups where id::text like 'f0420000-%';
delete from profiles where id::text like 'a0420000-%';
