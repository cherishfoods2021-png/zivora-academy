-- Tests for 028 (support plans and the teacher's journal). Own seed.
-- Parent R (…01) in Family R with learner R1 (own login …04); Parent S (…02) in Family S; Teacher V (…03) teaches R1.
\set QUIET on
insert into auth.users(id) values
 ('a0280000-0000-0000-0000-000000000001'),('a0280000-0000-0000-0000-000000000002'),('a0280000-0000-0000-0000-000000000003'),('a0280000-0000-0000-0000-000000000004');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0280000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0280000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0280000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0280000-0000-0000-0000-000000000004','R1 login','student','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0280000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0280000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0280000-0000-0000-0000-00000000000a','a0280000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0280000-0000-0000-0000-00000000000b','a0280000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values ('50280000-0000-0000-0000-000000000001','f0280000-0000-0000-0000-00000000000a','R1','a0280000-0000-0000-0000-000000000004');
insert into teacher_assignments values ('a0280000-0000-0000-0000-000000000003','50280000-0000-0000-0000-000000000001');

begin; select set_config('request.jwt.claim.sub','a0280000-0000-0000-0000-000000000003',true); set local role authenticated;
insert into support_plans(id,student_id,subject,skill,gap,plan,status,created_by) values
 ('b0280000-0000-0000-0000-000000000001','50280000-0000-0000-0000-000000000001','Mathematics','Halves','4 tries at halves, none right yet','Use fruit and paper strips','closed','a0280000-0000-0000-0000-000000000002');
select zt('The teacher starts a support plan; it opens as open, stamped with who started it', (select status='open' and created_by='a0280000-0000-0000-0000-000000000003' from support_plans where id='b0280000-0000-0000-0000-000000000001'));
insert into support_plan_steps(plan_id,kind,body,student_id) values ('b0280000-0000-0000-0000-000000000001','practice','Ten minutes with paper strips','50280000-0000-0000-0000-000000000099');
select zt('A step takes its learner from the plan, not from the browser', (select student_id='50280000-0000-0000-0000-000000000001' from support_plan_steps where plan_id='b0280000-0000-0000-0000-000000000001'));
select zt_blocked('A plan cannot be closed without an outcome', $q$update support_plans set status='closed' where id='b0280000-0000-0000-0000-000000000001'$q$);
select zt_blocked('The gap stays as first written', $q$update support_plans set gap='changed' where id='b0280000-0000-0000-0000-000000000001'$q$);
update support_plans set status='closed', outcome='Halves right on her own twice' where id='b0280000-0000-0000-0000-000000000001';
select zt('The teacher closes it with an outcome', (select status='closed' and closed_at is not null from support_plans where id='b0280000-0000-0000-0000-000000000001'));
select zt_blocked('A closed plan cannot be changed', $q$update support_plans set plan='x' where id='b0280000-0000-0000-0000-000000000001'$q$);
select zt_blocked('No steps on a closed plan', $q$insert into support_plan_steps(plan_id,kind,body) values ('b0280000-0000-0000-0000-000000000001','note','late')$q$);
select zt_blocked('A step cannot be edited', $q$update support_plan_steps set body='x' where plan_id='b0280000-0000-0000-0000-000000000001'$q$);
insert into journal_entries(id,student_id,area,observed_on,what_happened,interpretation,author_name) values
 ('e0280000-0000-0000-0000-000000000001','50280000-0000-0000-0000-000000000001','communication',(now() at time zone 'Asia/Karachi')::date,'Explained halves to her brother','Growing confidence','Someone else');
select zt('A journal note is stamped with its real author', (select author_id='a0280000-0000-0000-0000-000000000003' and author_name='Teacher V' from journal_entries where id='e0280000-0000-0000-0000-000000000001'));
select zt_blocked('No journal note dated in the future', $q$insert into journal_entries(student_id,area,observed_on,what_happened) values ('50280000-0000-0000-0000-000000000001','academic',(now() at time zone 'Asia/Karachi')::date + 2,'x')$q$);
select zt_blocked('Only the seven journal areas', $q$insert into journal_entries(student_id,area,observed_on,what_happened) values ('50280000-0000-0000-0000-000000000001','behaviour',(now() at time zone 'Asia/Karachi')::date,'x')$q$);
select zt_blocked('A journal note cannot be edited', $q$update journal_entries set what_happened='x' where id='e0280000-0000-0000-0000-000000000001'$q$);
commit;
select zt('Support plans, steps and journal notes are in the change log', (select count(distinct table_name) from audit_log where table_name in ('support_plans','support_plan_steps','journal_entries') and student_id='50280000-0000-0000-0000-000000000001')=3);

begin; select set_config('request.jwt.claim.sub','a0280000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent reads the plan, its steps and the journal', (select count(*) from support_plans)=1 and (select count(*) from support_plan_steps)=1 and (select count(*) from journal_entries)=1);
select zt_blocked('The parent cannot start a support plan', $q$insert into support_plans(student_id,subject,gap) values ('50280000-0000-0000-0000-000000000001','English','x')$q$);
select zt_blocked('The parent cannot write in the teacher''s journal', $q$insert into journal_entries(student_id,area,observed_on,what_happened) values ('50280000-0000-0000-0000-000000000001','academic',(now() at time zone 'Asia/Karachi')::date,'x')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0280000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('The child reads none of it', (select count(*) from support_plans)+(select count(*) from support_plan_steps)+(select count(*) from journal_entries)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a0280000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family reads none of it', (select count(*) from support_plans)+(select count(*) from support_plan_steps)+(select count(*) from journal_entries)=0);
select zt_blocked('Another family cannot start a plan for this learner', $q$insert into support_plans(student_id,subject,gap) values ('50280000-0000-0000-0000-000000000001','English','x')$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from journal_entries$q$);
rollback;

delete from journal_entries where student_id::text like '50280000-%';
delete from support_plans where student_id::text like '50280000-%';
delete from teacher_assignments where student_id::text like '50280000-%';
delete from students where id::text like '50280000-%';
delete from family_members where family_id::text like 'f0280000-%';
delete from family_groups where id::text like 'f0280000-%';
delete from profiles where id::text like 'a0280000-%';
