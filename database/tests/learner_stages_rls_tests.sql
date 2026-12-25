-- Tests for 046 (stage levels). Own seed.
-- Parent R (…01) in Family R with learner R1 (own login …04); Parent S (…02) in Family S;
-- Teacher V (…03) teaches R1; Teacher Q (…05) teaches R1 Quran only (045).
\set QUIET on
insert into auth.users(id) values
 ('a0460000-0000-0000-0000-000000000001'),('a0460000-0000-0000-0000-000000000002'),('a0460000-0000-0000-0000-000000000003'),
 ('a0460000-0000-0000-0000-000000000004'),('a0460000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0460000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0460000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0460000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0460000-0000-0000-0000-000000000004','R1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0460000-0000-0000-0000-000000000005','Teacher Q','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0460000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0460000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0460000-0000-0000-0000-00000000000a','a0460000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0460000-0000-0000-0000-00000000000b','a0460000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values ('50460000-0000-0000-0000-000000000001','f0460000-0000-0000-0000-00000000000a','R1','a0460000-0000-0000-0000-000000000004');
insert into teacher_assignments values ('a0460000-0000-0000-0000-000000000003','50460000-0000-0000-0000-000000000001');
insert into quran_teachers(teacher_profile_id,student_id) values ('a0460000-0000-0000-0000-000000000005','50460000-0000-0000-0000-000000000001');
set role service_role;
insert into learner_stages(id,student_id,subject,stage,kind,reason,decided_by) values
 ('d0460000-0000-0000-0000-000000000001','50460000-0000-0000-0000-000000000001','Mathematics',2,'placed','School report, Class 3','a0460000-0000-0000-0000-000000000003');
insert into learner_stages(id,student_id,subject,stage,from_stage,kind,decided_by) values
 ('d0460000-0000-0000-0000-000000000002','50460000-0000-0000-0000-000000000001','Mathematics',3,2,'moved_up','a0460000-0000-0000-0000-000000000003');
insert into learner_stages(id,student_id,subject,stage,kind,reason,evidence) values
 ('d0460000-0000-0000-0000-000000000003','50460000-0000-0000-0000-000000000001','English',2,'suggested','Read short passages on her own; past tense not yet secure.','{"confidence":"medium"}');
insert into learner_stages(id,student_id,subject,stage,kind,reason,suggestion_id) values
 ('d0460000-0000-0000-0000-000000000004','50460000-0000-0000-0000-000000000001','English',2,'placed','Approved Zivora''s suggestion.','d0460000-0000-0000-0000-000000000003');
reset role;
select zt_blocked('Zivora''s suggestion needs a reason', $q$insert into learner_stages(student_id,subject,stage,kind) values ('50460000-0000-0000-0000-000000000001','Science',2,'suggested')$q$);
select zt_blocked('Zivora never suggests the O Level course as a starting stage', $q$insert into learner_stages(student_id,subject,stage,kind,reason) values ('50460000-0000-0000-0000-000000000001','Science',6,'suggested','x')$q$);
select zt_blocked('Only a placement points to a suggestion', $q$insert into learner_stages(student_id,subject,stage,from_stage,kind,suggestion_id) values ('50460000-0000-0000-0000-000000000001','English',3,2,'moved_up','d0460000-0000-0000-0000-000000000003')$q$);
select zt('An approval keeps the suggestion it approved', (select suggestion_id::text from learner_stages where id='d0460000-0000-0000-0000-000000000004')='d0460000-0000-0000-0000-000000000003');
select zt_blocked('A starting stage needs a reason', $q$insert into learner_stages(student_id,subject,stage,kind) values ('50460000-0000-0000-0000-000000000001','English',2,'placed')$q$);
select zt_blocked('Nobody is placed straight at the O Level course', $q$insert into learner_stages(student_id,subject,stage,kind,reason) values ('50460000-0000-0000-0000-000000000001','English',6,'placed','x')$q$);
select zt_blocked('Moving up is one stage at a time', $q$insert into learner_stages(student_id,subject,stage,from_stage,kind) values ('50460000-0000-0000-0000-000000000001','Mathematics',5,3,'moved_up')$q$);
select zt_blocked('No Stage 7', $q$insert into learner_stages(student_id,subject,stage,from_stage,kind) values ('50460000-0000-0000-0000-000000000001','Mathematics',7,6,'moved_up')$q$);
select zt_blocked('A stage record cannot be changed, even by the server', $q$update learner_stages set stage=4 where id='d0460000-0000-0000-0000-000000000002'$q$);
select zt('Stage records are in the change log', (select count(*) from audit_log where table_name='learner_stages' and record_id::text like 'd0460000-%')=4);
select zt('The family export lists stage records', (zivora_export_family('f0460000-0000-0000-0000-00000000000a')->'learner_stages') is not null
  and jsonb_array_length(zivora_export_family('f0460000-0000-0000-0000-00000000000a')->'learner_stages')=4);

begin; select set_config('request.jwt.claim.sub','a0460000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads the stage records and Zivora''s suggestions', (select count(*) from learner_stages)=4);
select zt_blocked('The teacher cannot write a stage straight into the table (the server does it)', $q$insert into learner_stages(student_id,subject,stage,kind,reason) values ('50460000-0000-0000-0000-000000000001','English',2,'placed','x')$q$);
select zt_blocked('The teacher cannot delete a stage record', $q$delete from learner_stages where id='d0460000-0000-0000-0000-000000000001' returning 1/0$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0460000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads their child''s stages and Zivora''s suggestions', (select count(*) from learner_stages)=4);
select zt_blocked('The parent cannot set a stage', $q$insert into learner_stages(student_id,subject,stage,kind,reason) values ('50460000-0000-0000-0000-000000000001','English',2,'placed','x')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0460000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads no stage records (the server shows only the stage and the bar)', (select count(*) from learner_stages)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0460000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('A Quran-only teacher reads no stage records', (select count(*) from learner_stages)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0460000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads no stage records', (select count(*) from learner_stages)=0);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from learner_stages$q$);
rollback;

delete from learner_stages where student_id::text like '50460000-%';
delete from quran_teachers where student_id::text like '50460000-%';
delete from teacher_assignments where student_id::text like '50460000-%';
delete from students where id::text like '50460000-%';
delete from family_members where family_id::text like 'f0460000-%';
delete from family_groups where id::text like 'f0460000-%';
delete from profiles where id::text like 'a0460000-%';
