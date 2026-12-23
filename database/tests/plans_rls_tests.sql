-- Tests for 010 (pathways, lesson plans, reports). Same seed as the other test files.
\set QUIET on
set role service_role;
insert into pathway_versions(id,student_id,subject,version,status) values
 ('9a000000-0000-0000-0000-0000000000a1','5a100000-0000-0000-0000-000000000001','Mathematics',1,'approved'),
 ('9a000000-0000-0000-0000-0000000000b1','5b100000-0000-0000-0000-000000000001','Mathematics',1,'draft');
insert into lesson_plans(student_id,pathway_id,subject) values ('5a100000-0000-0000-0000-000000000001','9a000000-0000-0000-0000-0000000000a1','Mathematics');
insert into progress_reports(student_id,period_start,period_end,status) values ('5a100000-0000-0000-0000-000000000001','2026-12-14','2026-12-20','approved');  -- approved by the teacher (026)
reset role;
select zt_blocked('Only one active pathway per learner and subject',
  $q$insert into pathway_versions(student_id,subject,version,status) values ('5a100000-0000-0000-0000-000000000001','Mathematics',2,'approved')$q$);
select zt_blocked('Version numbers are unique per learner and subject',
  $q$insert into pathway_versions(student_id,subject,version) values ('5a100000-0000-0000-0000-000000000001','Mathematics',1)$q$);
select zt_blocked('A report period cannot end before it starts',
  $q$insert into progress_reports(student_id,period_start,period_end) values ('5a100000-0000-0000-0000-000000000001','2026-12-20','2026-12-14')$q$);
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Child reads no pathways, lesson plans or reports', (select count(*) from pathway_versions)+(select count(*) from lesson_plans)+(select count(*) from progress_reports)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A reads only Family A''s pathway, lesson and report',
  (select count(*) from pathway_versions)=1 and (select count(*) from lesson_plans)=1 and (select count(*) from progress_reports)=1);
select zt_blocked('Parent A cannot approve a pathway directly (only through the server)', $q$update pathway_versions set status='approved' where id='9a000000-0000-0000-0000-0000000000a1'$q$);
select zt_blocked('Parent A cannot write a report directly', $q$insert into progress_reports(student_id,period_start,period_end) values ('5a100000-0000-0000-0000-000000000001','2026-12-21','2026-12-27')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Assigned teacher reads the learner''s pathway, lesson and report',
  (select count(*) from pathway_versions)=1 and (select count(*) from lesson_plans)=1 and (select count(*) from progress_reports)=1);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B sees only Family B''s draft', (select count(*) from pathway_versions)=1 and (select count(*) from lesson_plans)=0 and (select count(*) from progress_reports)=0);
rollback;
