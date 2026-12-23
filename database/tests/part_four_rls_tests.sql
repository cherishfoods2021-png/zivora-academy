-- Tests for 025 (monthly reports, teacher comments, notice choices). Own seed.
-- Parent R (…01) in Family R with learner R1; Parent S (…02) in Family S; Teacher V (…03) teaches R1.
\set QUIET on
insert into auth.users(id) values
 ('a0250000-0000-0000-0000-000000000001'),('a0250000-0000-0000-0000-000000000002'),('a0250000-0000-0000-0000-000000000003');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0250000-0000-0000-0000-000000000001','Parent R','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0250000-0000-0000-0000-000000000002','Parent S','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0250000-0000-0000-0000-000000000003','Teacher V','teacher','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0250000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family R'),
 ('f0250000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family S');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0250000-0000-0000-0000-00000000000a','a0250000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0250000-0000-0000-0000-00000000000b','a0250000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name) values ('50250000-0000-0000-0000-000000000001','f0250000-0000-0000-0000-00000000000a','R1');
insert into teacher_assignments values ('a0250000-0000-0000-0000-000000000003','50250000-0000-0000-0000-000000000001');
set role service_role;
insert into progress_reports(id,student_id,kind,period_start,period_end) values
 ('e0250000-0000-0000-0000-000000000001','50250000-0000-0000-0000-000000000001','monthly','2026-12-01','2026-12-31');
reset role;
select zt('A monthly report can be stored', (select kind from progress_reports where id='e0250000-0000-0000-0000-000000000001')='monthly');
select zt_blocked('Only weekly, monthly or termly reports', $q$insert into progress_reports(student_id,kind,period_start,period_end) values ('50250000-0000-0000-0000-000000000001','daily','2026-12-01','2026-12-01')$q$);

begin; select set_config('request.jwt.claim.sub','a0250000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('The teacher reads the monthly report', (select count(*) from progress_reports where id='e0250000-0000-0000-0000-000000000001')=1);
select zt_blocked('The teacher cannot write a comment straight into the table (the server does it)', $q$update progress_reports set teacher_comment='x' where id='e0250000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a0250000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A parent cannot write a teacher comment', $q$update progress_reports set teacher_comment='x' where id='e0250000-0000-0000-0000-000000000001'$q$);
insert into notice_settings(profile_id, reports) values ('a0250000-0000-0000-0000-000000000001', false);
update notice_settings set last_seen_at=now() where profile_id='a0250000-0000-0000-0000-000000000001';
select zt('A parent saves their own notice choices', (select (not reports) and last_seen_at is not null from notice_settings where profile_id='a0250000-0000-0000-0000-000000000001'));
select zt_blocked('A parent cannot make choices for someone else', $q$insert into notice_settings(profile_id) values ('a0250000-0000-0000-0000-000000000002')$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0250000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another parent reads none of them', (select count(*) from notice_settings where profile_id='a0250000-0000-0000-0000-000000000001')=0);
select zt_blocked('Another parent cannot change them', $q$update notice_settings set reports=true where profile_id='a0250000-0000-0000-0000-000000000001'$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select * from notice_settings$q$);
rollback;

delete from notice_settings where profile_id::text like 'a0250000-%';
delete from progress_reports where id::text like 'e0250000-%';
delete from teacher_assignments where student_id::text like '50250000-%';
delete from students where id::text like '50250000-%';
delete from family_members where family_id::text like 'f0250000-%';
delete from family_groups where id::text like 'f0250000-%';
delete from profiles where id::text like 'a0250000-%';
