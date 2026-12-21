-- Tests for 013 (child details: teacher or admin only). Same seed as the other test files.
\set QUIET on
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt('Parent A can still see their children''s details', (select count(*) from students where family_id='fa000000-0000-0000-0000-000000000000')=2);
select zt_blocked('Parent A cannot change a child''s details', $q$update students set display_name='Renamed' where id='5a200000-0000-0000-0000-000000000002'$q$);
select zt_blocked('Parent A cannot set a child''s birth date directly', $q$update students set date_of_birth='2015-01-01' where id='5a200000-0000-0000-0000-000000000002'$q$);
select zt_blocked('Parent A cannot add a child directly', $q$insert into students(family_id,display_name) values ('fa000000-0000-0000-0000-000000000000','New')$q$);
select zt_blocked('Parent A cannot delete a child (and their records)', $q$delete from students where id='5a200000-0000-0000-0000-000000000002'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
update students set date_of_birth='2016-05-01' where id='5a100000-0000-0000-0000-000000000001';
select zt('The assigned teacher can set their learner''s birth date', (select date_of_birth from students where id='5a100000-0000-0000-0000-000000000001')='2016-05-01');
select zt_blocked('The teacher cannot change a learner they do not teach', $q$update students set display_name='X' where id='5a200000-0000-0000-0000-000000000002'$q$);
select zt_blocked('The teacher cannot delete a learner', $q$delete from students where id='5a100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt_blocked('A child cannot change their own details', $q$update students set display_name='Me' where id='5a100000-0000-0000-0000-000000000001'$q$);
rollback;
