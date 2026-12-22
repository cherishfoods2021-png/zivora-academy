-- Tests for 021 (admin levels). Own seed: earlier test files delete Family A.
\set QUIET on
insert into auth.users(id) values
 ('a0210000-0000-0000-0000-000000000001'),('a0210000-0000-0000-0000-000000000002'),
 ('a0210000-0000-0000-0000-000000000003'),('a0210000-0000-0000-0000-000000000004'),
 ('a0210000-0000-0000-0000-000000000005');
insert into profiles(id,display_name,role,admin_level,organisation_id) values
 ('a0210000-0000-0000-0000-000000000001','Owner 21','admin','owner','00000000-0000-0000-0000-0000000000aa'),
 ('a0210000-0000-0000-0000-000000000002','Academic 21','admin','academic','00000000-0000-0000-0000-0000000000aa'),
 ('a0210000-0000-0000-0000-000000000003','Finance 21','admin','finance','00000000-0000-0000-0000-0000000000aa'),
 ('a0210000-0000-0000-0000-000000000005','Parent 21','parent',null,'00000000-0000-0000-0000-0000000000aa');
insert into profiles(id,display_name,role,organisation_id) values
 ('a0210000-0000-0000-0000-000000000004','No level 21','admin','00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0210000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000aa','Family 21');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0210000-0000-0000-0000-000000000000','a0210000-0000-0000-0000-000000000005','parent','guardian');
insert into students(id,family_id,display_name) values
 ('50210000-0000-0000-0000-000000000001','f0210000-0000-0000-0000-000000000000','L21');

select zt('An admin made without a level gets academic, never owner',
  (select admin_level from profiles where id='a0210000-0000-0000-0000-000000000004')='academic');

begin; select set_config('request.jwt.claim.sub','a0210000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('An owner admin reads every learner', (select count(*) from students where id='50210000-0000-0000-0000-000000000001')=1 and zivora_admin_level()='owner');
commit;
begin; select set_config('request.jwt.claim.sub','a0210000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('An academic admin reads every learner', (select count(*) from students where id='50210000-0000-0000-0000-000000000001')=1 and zivora_is_admin());
select zt_blocked('An academic admin cannot change an admin''s level', $q$update profiles set admin_level='owner' where id='a0210000-0000-0000-0000-000000000002'$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0210000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('A finance admin is not an academy-wide admin', not zivora_is_admin() and zivora_admin_level()='finance');
select zt('A finance admin reads no learner', (select count(*) from students)=0);
select zt('A finance admin reads no family member or guardian', (select count(*) from family_members)=0);
commit;
begin; select set_config('request.jwt.claim.sub','a0210000-0000-0000-0000-000000000005',true); set local role authenticated;
select zt('A parent has no admin level', zivora_admin_level() is null and not zivora_is_admin());
select zt_blocked('A parent cannot give themselves an admin level', $q$update profiles set admin_level='owner', role='admin' where id='a0210000-0000-0000-0000-000000000005'$q$);
commit;

-- The server (database owner here) changes levels; the last owner stays.
select zt('A non-admin cannot hold a level', (select count(*) from profiles where admin_level is not null and role <> 'admin')=0);
update profiles set admin_level='finance' where id='a0210000-0000-0000-0000-000000000002';
select zt('The server can change an admin''s level', (select admin_level from profiles where id='a0210000-0000-0000-0000-000000000002')='finance');
update profiles set role='teacher' where id='a0210000-0000-0000-0000-000000000004';
select zt('Leaving the admin role clears the level', (select admin_level from profiles where id='a0210000-0000-0000-0000-000000000004') is null);
do $$ begin
  -- Other test files may leave owners behind; make this the only one for the check.
  update profiles set admin_level='academic' where admin_level='owner' and id <> 'a0210000-0000-0000-0000-000000000001';
  begin
    update profiles set admin_level='academic' where id='a0210000-0000-0000-0000-000000000001';
    perform zt('The last owner cannot be demoted', false);
  exception when others then perform zt('The last owner cannot be demoted', sqlerrm like '%at least one owner%');
  end;
end $$;

delete from students where id='50210000-0000-0000-0000-000000000001';
delete from family_members where family_id='f0210000-0000-0000-0000-000000000000';
delete from family_groups where id='f0210000-0000-0000-0000-000000000000';
alter table profiles disable trigger zivora_keep_an_owner;
delete from profiles where id::text like 'a0210000-%';
alter table profiles enable trigger zivora_keep_an_owner;
delete from auth.users where id::text like 'a0210000-%';
