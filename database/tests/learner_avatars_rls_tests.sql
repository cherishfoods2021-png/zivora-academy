-- Tests for 041 (learner avatars). Own seed.
-- Parent P (…01) in Family P with learners P1 (own login …04) and P2 (own login …05); Parent Q (…02) in Family Q; Teacher W (…03) teaches P1; Admin (…06).
\set QUIET on
insert into auth.users(id) values
 ('a0410000-0000-0000-0000-000000000001'),('a0410000-0000-0000-0000-000000000002'),('a0410000-0000-0000-0000-000000000003'),
 ('a0410000-0000-0000-0000-000000000004'),('a0410000-0000-0000-0000-000000000005'),('a0410000-0000-0000-0000-000000000006');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0410000-0000-0000-0000-000000000001','Parent P','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0410000-0000-0000-0000-000000000002','Parent Q','parent','00000000-0000-0000-0000-0000000000aa'),
 ('a0410000-0000-0000-0000-000000000003','Teacher W','teacher','00000000-0000-0000-0000-0000000000aa'),
 ('a0410000-0000-0000-0000-000000000004','P1 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0410000-0000-0000-0000-000000000005','P2 login','student','00000000-0000-0000-0000-0000000000aa'),
 ('a0410000-0000-0000-0000-000000000006','Admin Z','admin','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0410000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0410000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0410000-0000-0000-0000-00000000000a','a0410000-0000-0000-0000-000000000001','parent','guardian'),
 ('f0410000-0000-0000-0000-00000000000b','a0410000-0000-0000-0000-000000000002','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50410000-0000-0000-0000-000000000001','f0410000-0000-0000-0000-00000000000a','P1','a0410000-0000-0000-0000-000000000004'),
 ('50410000-0000-0000-0000-000000000002','f0410000-0000-0000-0000-00000000000a','P2','a0410000-0000-0000-0000-000000000005');
insert into teacher_assignments values ('a0410000-0000-0000-0000-000000000003','50410000-0000-0000-0000-000000000001');

-- The child makes and changes her own avatar.
begin; select set_config('request.jwt.claim.sub','a0410000-0000-0000-0000-000000000004',true); set local role authenticated;
insert into learner_avatars(student_id,look,updated_by,created_at) values
 ('50410000-0000-0000-0000-000000000001','{"v":1,"skin":"s4","hair":"curly","hairColour":"black","top":"hoodie","expression":"happy"}','a0410000-0000-0000-0000-000000000003','2000-01-01');
select zt('The learner saves her avatar, stamped as hers by the database', (select updated_by='a0410000-0000-0000-0000-000000000004' and created_at > now() - interval '1 hour' from learner_avatars where student_id='50410000-0000-0000-0000-000000000001'));
update learner_avatars set look='{"v":1,"skin":"s4","hair":"buns","hairColour":"purple","top":"kurta","expression":"cheeky"}' where student_id='50410000-0000-0000-0000-000000000001';
select zt('She changes it whenever she likes', (select look->>'hair'='buns' from learner_avatars where student_id='50410000-0000-0000-0000-000000000001'));
select zt_blocked('A picture or free text is refused', $q$update learner_avatars set look='{"hair":"<script>alert(1)</script>"}' where student_id='50410000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A look that is not a set of choices is refused', $q$update learner_avatars set look='["curly"]' where student_id='50410000-0000-0000-0000-000000000001'$q$);
select zt_blocked('A huge look is refused', $q$update learner_avatars set look=(select jsonb_object_agg('k' || chr(97 + (g % 26)) || chr(97 + (g / 26)), 'x') from generate_series(0, 40) g) where student_id='50410000-0000-0000-0000-000000000001'$q$);
select zt_blocked('Her avatar can''t move to another learner', $q$update learner_avatars set student_id='50410000-0000-0000-0000-000000000002' where student_id='50410000-0000-0000-0000-000000000001'$q$);
select zt_blocked('She can''t make an avatar for her sibling', $q$insert into learner_avatars(student_id,look) values ('50410000-0000-0000-0000-000000000002','{"v":1}')$q$);
select zt_blocked('She can''t delete it', $q$delete from learner_avatars where student_id='50410000-0000-0000-0000-000000000001'$q$);
commit;
select zt('Avatar changes are in the change log', (select count(*) from audit_log where table_name='learner_avatars' and student_id='50410000-0000-0000-0000-000000000001')>=2);

begin; select set_config('request.jwt.claim.sub','a0410000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('A sibling can''t see it', (select count(*) from learner_avatars)=0);
update learner_avatars set look='{"v":1}' where student_id='50410000-0000-0000-0000-000000000001';
rollback;
select zt('A sibling can''t change it', (select look->>'hair'='buns' from learner_avatars where student_id='50410000-0000-0000-0000-000000000001'));

begin; select set_config('request.jwt.claim.sub','a0410000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The parent sees her avatar', (select count(*) from learner_avatars)=1);
update learner_avatars set look='{"v":1}' where student_id='50410000-0000-0000-0000-000000000001';
select zt('The parent can''t change it (it is the child''s own)', (select look->>'hair'='buns' from learner_avatars where student_id='50410000-0000-0000-0000-000000000001'));
select zt_blocked('The parent can''t make one for a child', $q$insert into learner_avatars(student_id,look) values ('50410000-0000-0000-0000-000000000002','{"v":1}')$q$);
rollback;

begin; select set_config('request.jwt.claim.sub','a0410000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('Her teacher sees her avatar', (select count(*) from learner_avatars)=1);
update learner_avatars set look='{"v":1}' where student_id='50410000-0000-0000-0000-000000000001';
select zt('The teacher can''t change it', (select look->>'hair'='buns' from learner_avatars where student_id='50410000-0000-0000-0000-000000000001'));
rollback;

begin; select set_config('request.jwt.claim.sub','a0410000-0000-0000-0000-000000000006',true); set local role authenticated;
select zt('An admin sees it', (select count(*) from learner_avatars)=1);
rollback;
begin; select set_config('request.jwt.claim.sub','a0410000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('Another family sees none', (select count(*) from learner_avatars)=0);
select zt_blocked('Another family can''t make one for the child', $q$insert into learner_avatars(student_id,look) values ('50410000-0000-0000-0000-000000000001','{"v":1}')$q$);
rollback;
begin; set local role anon;
select zt_blocked('Someone signed out reads none', $q$select 1/0 from learner_avatars$q$);
rollback;
select zt('The family export includes the avatar', (select jsonb_array_length(zivora_export_family('f0410000-0000-0000-0000-00000000000a')->'learner_avatars')=1));
select zt('The family export keeps the earlier tables', (select zivora_export_family('f0410000-0000-0000-0000-00000000000a') ?& array['learner_notes','learner_projects','teacher_assistant_requests','resource_shares','teacher_meetings']));

delete from learner_avatars where student_id::text like '50410000-%';
delete from teacher_assignments where student_id::text like '50410000-%';
delete from students where id::text like '50410000-%';
delete from family_members where family_id::text like 'f0410000-%';
delete from family_groups where id::text like 'f0410000-%';
delete from profiles where id::text like 'a0410000-%';
