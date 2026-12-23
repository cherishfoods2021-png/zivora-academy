-- Tests for 036 (teacher development). Own seed.
-- Teacher V (…03), Teacher W (…05), Parent R (…01), Admin O (…06, owner).
\set QUIET on
insert into auth.users(id) values
 ('a0360000-0000-0000-0000-000000000001'),('a0360000-0000-0000-0000-000000000003'),('a0360000-0000-0000-0000-000000000005'),('a0360000-0000-0000-0000-000000000006');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0360000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0360000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0360000-0000-0000-0000-000000000005','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa');
insert into profiles(id,display_name,role,organisation_id,admin_level) values
 ('a0360000-0000-0000-0000-000000000006','Admin O','admin','00000000-0000-0000-0000-0000000000aa','owner');

begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into teacher_development(id,teacher_profile_id,kind,title,body) values ('d0360000-0000-0000-0000-000000000001','a0360000-0000-0000-0000-000000000003','goal','Use more visual models for fractions','By January');
insert into teacher_development(teacher_profile_id,kind,title,hours,done_on) values ('a0360000-0000-0000-0000-000000000003','training','Cambridge maths webinar',1.5,(now() at time zone 'Asia/Karachi')::date);
select zt('A teacher adds their own goal and training, stamped as theirs', (select count(*) from teacher_development where author_id='a0360000-0000-0000-0000-000000000003')=2);
select zt_blocked('A teacher cannot write an entry for another teacher', $q$insert into teacher_development(teacher_profile_id,kind,title) values ('a0360000-0000-0000-0000-000000000005','goal','x')$q$);
select zt_blocked('A teacher cannot write feedback', $q$insert into teacher_development(teacher_profile_id,kind,title) values ('a0360000-0000-0000-0000-000000000003','feedback','I am great')$q$);
select zt_blocked('Hours go only on training', $q$insert into teacher_development(teacher_profile_id,kind,title,hours) values ('a0360000-0000-0000-0000-000000000003','goal','x',2)$q$);
update teacher_development set status='done' where id='d0360000-0000-0000-0000-000000000001';
select zt('The teacher marks their goal done', (select status from teacher_development where id='d0360000-0000-0000-0000-000000000001')='done');
commit;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000006',true); set local role authenticated;
insert into teacher_development(id,teacher_profile_id,kind,title,body) values ('d0360000-0000-0000-0000-000000000002','a0360000-0000-0000-0000-000000000003','feedback','Lovely fractions lesson','The paper strips worked well.');
select zt('The coordinator reads the teacher''s entries and writes feedback stamped as theirs', (select count(*) from teacher_development where teacher_profile_id='a0360000-0000-0000-0000-000000000003')=3
  and (select author_name from teacher_development where id='d0360000-0000-0000-0000-000000000002')='Admin O');
select zt_blocked('The coordinator cannot change the teacher''s own entry', $q$update teacher_development set title='changed' where id='d0360000-0000-0000-0000-000000000001'$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads the feedback written for them', (select count(*) from teacher_development where kind='feedback')=1);
select zt_blocked('Feedback stays as written', $q$update teacher_development set body='x' where id='d0360000-0000-0000-0000-000000000002'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('Another teacher reads none of it', (select count(*) from teacher_development)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0360000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('A parent reads none of it', (select count(*) from teacher_development)=0);
select zt_blocked('A parent cannot add an entry', $q$insert into teacher_development(teacher_profile_id,kind,title) values ('a0360000-0000-0000-0000-000000000001','goal','x')$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from teacher_development$q$);
rollback;
select zt('Development entries are in the change log', (select count(*) from audit_log where table_name='teacher_development')>=4);

delete from teacher_development where teacher_profile_id::text like 'a0360000-%';
