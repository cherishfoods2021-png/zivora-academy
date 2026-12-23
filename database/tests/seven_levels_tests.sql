-- Tests for 040 (seven mastery levels). Checks the new labels are accepted and the old ones refused.
\set QUIET on
select zt('Skills take the seven new levels', (select count(*) from pg_constraint where conname='skill_progress_status_check' and pg_get_constraintdef(oid) like '%Retention confirmed%' and pg_get_constraintdef(oid) not like '%Practising%')=1);
select zt('Teacher decisions take the new levels', (select count(*) from pg_constraint where conname='mastery_decisions_teacher_status_check' and pg_get_constraintdef(oid) like '%Supported understanding%' and pg_get_constraintdef(oid) not like '%Nearly secure%')=1);
select zt('Decisions are still kept as written', (select count(*) from pg_trigger where tgname='zivora_mastery_decision_fixed' and tgenabled='O')=1);
