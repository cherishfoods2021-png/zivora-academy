-- Tests for 011 (optional subjects). Runs after the other test files on the same
-- test database and reuses their seed: Parent A (a1...), A1 (5a1..., linked to
-- learner a2...), Parent B (b1...), teacher (c1...). Prints PASS/FAIL.
\set QUIET on
select zt('Islamic studies is off for every learner until it is turned on',
  (select count(*) from students where optional_subjects <> '{}')=0);
select zt_blocked('Only known optional subjects can be stored',
  $q$update students set optional_subjects=array['Astrology'] where id='5a100000-0000-0000-0000-000000000001'$q$);
begin; select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A parent cannot change their child''s subjects directly (teacher or admin only, from 013)', $q$update students set optional_subjects=array['Islamic studies'] where id='5a100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','b1000000-0000-0000-0000-000000000001',true); set local role authenticated;
select zt_blocked('A parent from another family cannot change it', $q$update students set optional_subjects=array['Islamic studies'] where id='5a100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','a2000000-0000-0000-0000-000000000002',true); set local role authenticated;
select zt_blocked('A learner cannot change their own subjects', $q$update students set optional_subjects=array['Islamic studies'] where id='5a100000-0000-0000-0000-000000000001'$q$);
rollback;
begin; select set_config('request.jwt.claim.sub','c1000000-0000-0000-0000-000000000001',true); set local role authenticated;
update students set optional_subjects=array['Islamic studies'] where id='5a100000-0000-0000-0000-000000000001';
select zt('The learner''s teacher can turn Islamic studies on (from 013)',
  (select optional_subjects from students where id='5a100000-0000-0000-0000-000000000001')=array['Islamic studies']);
rollback;
begin; set local role anon;
select zt_blocked('A signed-out visitor cannot change it', $q$update students set optional_subjects=array['Islamic studies']$q$);
rollback;
