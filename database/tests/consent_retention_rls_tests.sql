-- Tests for 014 (consent records, export, deletion and retention). Same seed
-- as the other test files. Runs last: it deletes the seed families.
\set QUIET on
-- Consent: a parent records their own agreement for their own family.
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
insert into consents(family_id,profile_id,wording_version,agreed_at)
  values ('fa000000-0000-0000-0000-000000000000','a1000000-0000-0000-0000-000000000001','test-v1','2000-01-01');
select zt('Parent A records consent for their family, timed by the database not the browser',
  (select agreed_at > now() - interval '1 minute' from consents where wording_version='test-v1'));
select zt_blocked('Parent A cannot record consent for Family B', $q$insert into consents(family_id,profile_id,wording_version) values ('fb000000-0000-0000-0000-000000000000','a1000000-0000-0000-0000-000000000001','test-v1b')$q$);
select zt_blocked('Parent A cannot record consent in another person''s name', $q$insert into consents(family_id,profile_id,wording_version) values ('fa000000-0000-0000-0000-000000000000','b1000000-0000-0000-0000-000000000001','test-v1c')$q$);
select zt_blocked('Parent A cannot change a consent record', $q$update consents set wording_version='x'$q$);
select zt_blocked('Parent A cannot delete a consent record', $q$delete from consents$q$);
commit;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent B cannot see Family A''s consent', (select count(*) from consents)=0);
rollback;
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt('A child cannot see consent records', (select count(*) from consents)=0);
select zt_blocked('A child cannot agree on the family''s behalf', $q$insert into consents(family_id,profile_id,wording_version) values ('fa000000-0000-0000-0000-000000000000','a2000000-0000-0000-0000-000000000002','test-v2')$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('The teacher cannot see consent records', (select count(*) from consents)=0);
rollback;
select zt('A signed-out visitor has no access to consents', not has_table_privilege('anon','public.consents','select'));

-- Only the platform owner (database owner) can export, delete or purge.
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A parent cannot run the family export', $q$select zivora_export_family('fa000000-0000-0000-0000-000000000000')$q$);
select zt_blocked('A parent cannot run the family delete', $q$select zivora_delete_family('fb000000-0000-0000-0000-000000000000')$q$);
select zt_blocked('A parent cannot run the retention purge', $q$select zivora_purge_expired(true)$q$);
rollback;
begin; set local role service_role;
select zt_blocked('The server cannot run the family delete', $q$select zivora_delete_family('fb000000-0000-0000-0000-000000000000')$q$);
select zt_blocked('The server cannot run the retention purge', $q$select zivora_purge_expired(true)$q$);
rollback;

-- Export (owner).
select zt('The export holds the family''s children and their records, and nothing of Family B',
  (select jsonb_array_length(e->'students')=2 and jsonb_array_length(e->'assessment_records')>=2
          and jsonb_array_length(e->'consents')=1 and position('5b100000' in e::text)=0
          and position('fb000000' in e::text)=0
   from (select zivora_export_family('fa000000-0000-0000-0000-000000000000') e) x));

-- Retention: a dry run counts and deletes nothing.
update family_groups set left_at = now() - interval '13 months' where id='fb000000-0000-0000-0000-000000000000';
update family_groups set left_at = now() - interval '2 months' where id='fa000000-0000-0000-0000-000000000000';
insert into audit_log(at,actor_kind,table_name,action) values (now() - interval '4 years','database','students','update');
select zt('A retention dry run lists only the family that left over 12 months ago, and deletes nothing',
  (select r->'families_to_delete' = '["fb000000-0000-0000-0000-000000000000"]'::jsonb and (r->>'audit_entries_to_delete')::int = 1
   from (select zivora_purge_expired() r) x)
  and exists (select 1 from students where id='5b100000-0000-0000-0000-000000000001'));
select zivora_purge_expired(true) \gset purge_
select zt('Applied retention deletes Family B, its child, records and Parent B''s account',
  not exists (select 1 from family_groups where id='fb000000-0000-0000-0000-000000000000')
  and not exists (select 1 from students where id='5b100000-0000-0000-0000-000000000001')
  and not exists (select 1 from assessment_records where id='e0000000-0000-0000-0000-0000000000b1')
  and not exists (select 1 from auth.users where id='b1000000-0000-0000-0000-000000000001'));
select zt('Applied retention removes Family B''s audit entries and entries over 3 years old',
  not exists (select 1 from audit_log where family_id='fb000000-0000-0000-0000-000000000000' or student_id='5b100000-0000-0000-0000-000000000001')
  and not exists (select 1 from audit_log where at < now() - interval '3 years'));
select zt('Family A (left 2 months ago) is kept with its records',
  (select count(*) from students where family_id='fa000000-0000-0000-0000-000000000000')=2);
select zt_blocked('After a purge the audit log is append-only again', $q$delete from audit_log$q$);
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select set_config('zivora.purging','on',true) \gset ignore_
select zt_blocked('Setting the purge switch by hand does not let a parent delete log entries', $q$delete from audit_log$q$);
rollback;

-- Deleting a family on request.
select zivora_delete_family('fa000000-0000-0000-0000-000000000000') \gset del_
select zt('Deleting Family A removes its children, records, consents and dashboard groups',
  not exists (select 1 from students where family_id='fa000000-0000-0000-0000-000000000000')
  and not exists (select 1 from assessment_records where student_id in ('5a100000-0000-0000-0000-000000000001','5a200000-0000-0000-0000-000000000002'))
  and not exists (select 1 from consents where family_id='fa000000-0000-0000-0000-000000000000')
  and not exists (select 1 from family_app_state where family_id='fa000000-0000-0000-0000-000000000000'));
select zt('Deleting Family A removes the parent''s and child''s accounts but keeps the teacher''s',
  not exists (select 1 from auth.users where id in ('a1000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000002'))
  and exists (select 1 from auth.users where id='c1000000-0000-0000-0000-000000000001'));
select zt('Deleting Family A removes its audit entries',
  not exists (select 1 from audit_log where family_id='fa000000-0000-0000-0000-000000000000'
              or student_id in ('5a100000-0000-0000-0000-000000000001','5a200000-0000-0000-0000-000000000002')));
