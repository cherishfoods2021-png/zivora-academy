-- Zivora RLS tests. Run on a TEST database only (local PostgreSQL with
-- test_supabase_stub.sql, or a throwaway Supabase project). Prints PASS/FAIL.
\set QUIET on
create or replace function public.zt(name text, ok boolean) returns void language plpgsql as $$
begin raise notice '%  %', case when ok then 'PASS' else 'FAIL' end, name; end $$;
-- Runs a write; PASS if it is refused (error) or changes no rows.
create or replace function public.zt_blocked(name text, stmt text) returns void language plpgsql as $$
declare n int;
begin
  begin execute stmt; get diagnostics n = row_count;
  exception when others then n := 0; end;
  perform public.zt(name, n = 0);
end $$;
grant execute on function public.zt(text,boolean), public.zt_blocked(text,text) to anon, authenticated;

-- Seed (as database owner, which bypasses RLS)
insert into auth.users(id) values
 ('a1000000-0000-0000-0000-000000000001'),('a2000000-0000-0000-0000-000000000002'),
 ('b1000000-0000-0000-0000-000000000001'),('c1000000-0000-0000-0000-000000000001');
insert into organisations(id,name,slug) values ('00000000-0000-0000-0000-0000000000aa','Zivora','zivora');
insert into profiles(id,display_name,role,organisation_id) values
 ('a1000000-0000-0000-0000-000000000001','Parent A','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a2000000-0000-0000-0000-000000000002','Child A1','student','00000000-0000-0000-0000-0000000000aa'),
 ('b1000000-0000-0000-0000-000000000001','Parent B','parent','00000000-0000-0000-0000-0000000000aa'),
 ('c1000000-0000-0000-0000-000000000001','Teacher','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('fa000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family A'),
 ('fb000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family B');
insert into family_members(family_id,profile_id,relationship) values
 ('fa000000-0000-0000-0000-000000000000','a1000000-0000-0000-0000-000000000001','parent'),
 ('fa000000-0000-0000-0000-000000000000','a2000000-0000-0000-0000-000000000002','child'),
 ('fb000000-0000-0000-0000-000000000000','b1000000-0000-0000-0000-000000000001','parent');
insert into students(id,family_id,profile_id,display_name) values
 ('5a100000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000000','a2000000-0000-0000-0000-000000000002','A1'),
 ('5a200000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000000',null,'A2'),
 ('5b100000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000000',null,'B1');
insert into teacher_assignments values ('c1000000-0000-0000-0000-000000000001','5a100000-0000-0000-0000-000000000001');
insert into assessment_records(id,student_id,subject) values
 ('e0000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','maths'),
 ('e0000000-0000-0000-0000-0000000000a2','5a200000-0000-0000-0000-000000000002','maths'),
 ('e0000000-0000-0000-0000-0000000000b1','5b100000-0000-0000-0000-000000000001','maths');
insert into learning_sessions(student_id,subject,activity_title) values
 ('5a100000-0000-0000-0000-000000000001','maths','x'),('5b100000-0000-0000-0000-000000000001','maths','y');

-- Apply the migration under test here (the runner passes it with -f before this file, or not).
\if :{?migration}
\i :migration
\endif

-- Parent A
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A sees only their 2 children', (select count(*) from students)=2);
select zt('Parent A sees no Family B assessments', (select count(*) from assessment_records where student_id='5b100000-0000-0000-0000-000000000001')=0);
select zt('Parent A sees no Family B sessions', (select count(*) from learning_sessions where student_id='5b100000-0000-0000-0000-000000000001')=0);
select zt_blocked('Parent A cannot add an assessment for a Family B child', $q$insert into assessment_records(student_id,subject) values ('5b100000-0000-0000-0000-000000000001','x')$q$);
select zt_blocked('Parent A cannot make themselves admin', $q$update profiles set role='admin' where id=auth.uid()$q$);
select zt_blocked('Parent A cannot move to another organisation', $q$update profiles set organisation_id=null where id=auth.uid()$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
update profiles set display_name='Razwan' where id=auth.uid();
select zt('Parent A can still change their display name', (select display_name from profiles where id=auth.uid())='Razwan');
insert into assessment_records(student_id,subject,assessed_by) values ('5a200000-0000-0000-0000-000000000002','english','c1000000-0000-0000-0000-000000000001');
select zt('Saved assessment records who really saved it', (select assessed_by from assessment_records where subject='english')='a1000000-0000-0000-0000-000000000001');
rollback;

-- Child A1 (signed in as a student)
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
-- 002 let a child read their own assessments; 005 hides assessments from children.
select zt(case when to_regclass('public.learner_logins') is null then 'Child can read their own assessment (002)' else 'Child cannot read even their own assessment (005)' end,
  (select count(*) from assessment_records where student_id='5a100000-0000-0000-0000-000000000001') = case when to_regclass('public.learner_logins') is null then 1 else 0 end);
select zt('Child cannot read a sibling''s assessment', (select count(*) from assessment_records where student_id='5a200000-0000-0000-0000-000000000002')=0);
select zt_blocked('Child cannot edit a sibling''s assessment', $q$update assessment_records set score=100 where id='e0000000-0000-0000-0000-0000000000a2'$q$);
select zt_blocked('Child cannot edit their own assessment', $q$update assessment_records set score=100 where id='e0000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Child cannot delete a sibling', $q$delete from students where id='5a200000-0000-0000-0000-000000000002'$q$);
rollback;

-- Teacher
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Teacher sees only their assigned student', (select count(*) from students)=1);
select zt('Teacher sees no Family B records', (select count(*) from assessment_records where student_id='5b100000-0000-0000-0000-000000000001')=0);
rollback;

-- Signed-out visitor
begin; set local role anon;
select zt('Signed-out visitor sees no students', (select count(*) from students)=0);
select zt('Signed-out visitor sees no profiles', (select count(*) from profiles)=0);
rollback;
