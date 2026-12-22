-- Tests for 022 (fees inside Zivora). Own seed: earlier test files delete Family A.
\set QUIET on
insert into auth.users(id) values
 ('a0220000-0000-0000-0000-000000000001'),('a0220000-0000-0000-0000-000000000002'),
 ('a0220000-0000-0000-0000-000000000003'),('a0220000-0000-0000-0000-000000000004'),
 ('a0220000-0000-0000-0000-000000000005'),('a0220000-0000-0000-0000-000000000006');
insert into profiles(id,display_name,role,admin_level,organisation_id) values
 ('a0220000-0000-0000-0000-000000000001','Owner 22','admin','owner','00000000-0000-0000-0000-0000000000aa'),
 ('a0220000-0000-0000-0000-000000000002','Finance 22','admin','finance','00000000-0000-0000-0000-0000000000aa'),
 ('a0220000-0000-0000-0000-000000000003','Academic 22','admin','academic','00000000-0000-0000-0000-0000000000aa'),
 ('a0220000-0000-0000-0000-000000000004','Parent P','parent',null,'00000000-0000-0000-0000-0000000000aa'),
 ('a0220000-0000-0000-0000-000000000005','Parent Q','parent',null,'00000000-0000-0000-0000-0000000000aa'),
 ('a0220000-0000-0000-0000-000000000006','Learner P','student',null,'00000000-0000-0000-0000-0000000000aa');
insert into family_groups(id,organisation_id,name) values
 ('f0220000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000aa','Family P'),
 ('f0220000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-0000000000aa','Family Q');
insert into family_members(family_id,profile_id,relationship,member_role) values
 ('f0220000-0000-0000-0000-00000000000a','a0220000-0000-0000-0000-000000000004','parent','guardian'),
 ('f0220000-0000-0000-0000-00000000000b','a0220000-0000-0000-0000-000000000005','parent','guardian');
insert into students(id,family_id,display_name,profile_id) values
 ('50220000-0000-0000-0000-000000000001','f0220000-0000-0000-0000-00000000000a','P1','a0220000-0000-0000-0000-000000000006');

begin; select set_config('request.jwt.claim.sub','a0220000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('A finance admin reads family names to bill them', (select count(*) from family_groups where id::text like 'f0220000-%')=2);
select zt('A finance admin still reads no learner or family member', (select count(*) from students)=0 and (select count(*) from family_members)=0);
insert into fee_invoices(family_id,title,amount,due_on) values
 ('f0220000-0000-0000-0000-00000000000a','January tuition',15000,'2027-01-05'),
 ('f0220000-0000-0000-0000-00000000000b','January tuition',15000,'2027-01-05');
update fee_invoices set status='paid', paid_on='2027-01-03', paid_how='Bank transfer' where family_id='f0220000-0000-0000-0000-00000000000a';
select zt('A finance admin adds fees and marks one paid', (select count(*) from fee_invoices where status='paid')=1 and (select count(*) from fee_invoices)=2);
select zt_blocked('A fee cannot be marked paid without a date', $q$update fee_invoices set status='paid' where family_id='f0220000-0000-0000-0000-00000000000b'$q$);
select zt_blocked('A fee cannot be zero', $q$insert into fee_invoices(family_id,title,amount,due_on) values ('f0220000-0000-0000-0000-00000000000b','Nothing',0,'2027-01-05')$q$);
commit;

begin; select set_config('request.jwt.claim.sub','a0220000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('An owner admin reads every fee', (select count(*) from fee_invoices)=2);
commit;
begin; select set_config('request.jwt.claim.sub','a0220000-0000-0000-0000-000000000003',true); set local role authenticated;
select zt('An academic admin reads no fees', (select count(*) from fee_invoices)=0);
select zt_blocked('An academic admin cannot add a fee', $q$insert into fee_invoices(family_id,title,amount,due_on) values ('f0220000-0000-0000-0000-00000000000b','X',10,'2027-01-05')$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0220000-0000-0000-0000-000000000004',true); set local role authenticated;
select zt('A parent reads only their own family''s fees', (select string_agg(status, ',') from fee_invoices)='paid');
select zt_blocked('A parent cannot mark a fee paid', $q$update fee_invoices set status='paid', paid_on='2027-01-01' where family_id='f0220000-0000-0000-0000-00000000000b'$q$);
select zt_blocked('A parent cannot change their own fee', $q$update fee_invoices set amount=1$q$);
select zt_blocked('A parent cannot add a fee', $q$insert into fee_invoices(family_id,title,amount,due_on) values ('f0220000-0000-0000-0000-00000000000a','X',10,'2027-01-05')$q$);
commit;
begin; select set_config('request.jwt.claim.sub','a0220000-0000-0000-0000-000000000006',true); set local role authenticated;
select zt('A child reads no fees', (select count(*) from fee_invoices)=0);
commit;
begin; set local role anon;
select zt('Someone signed out reads no fees', (select count(*) from fee_invoices)=0);
commit;
select zt('Fee changes go in the change log', (select count(*) from audit_log where table_name='fee_invoices')>=3);

delete from fee_invoices where family_id::text like 'f0220000-%';
delete from students where id='50220000-0000-0000-0000-000000000001';
delete from family_members where family_id::text like 'f0220000-%';
delete from family_groups where id::text like 'f0220000-%';
alter table profiles disable trigger zivora_keep_an_owner;
delete from profiles where id::text like 'a0220000-%';
alter table profiles enable trigger zivora_keep_an_owner;
delete from auth.users where id::text like 'a0220000-%';
