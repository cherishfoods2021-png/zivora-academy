#!/bin/sh
# Usage: run_tests.sh <psql connection args...>   e.g. run_tests.sh -h /tmp/pg -p 5544 -U postgres
# Builds fresh test databases and prints PASS/FAIL for each:
#   before  = 001 only (shows the V23 holes)
#   after   = 001 + 002 (the V24 security fixes)
#   current = every migration, plus the 004 record-table, 005 learner-login 006 AI check-in 008 tutor session 009 skill progress and 010 plans and reports 011 optional subjects 012 audit log, 013 child details, 015 observations and 014 consent and retention tests, 017 people management 018 admin privacy 019 classes and timetables 020 announcements 021 admin levels, 022 fees, 023 parent read-only results, 024 family messages, 025 monthly reports and notice choices 026 the teacher approving the AI's work 027 mastery decisions and 028 support plans and the journal, 031 learner projects and 032 teacher notes for learners and 033 the resource library, 034 teacher workload, 038 the teaching assistant, 039 teacher development, 040 seven mastery levels and 040 the seven mastery levels, 041 learner avatars, 042 Quran progress, 043 class join links, 044 their days, 045 the Quran-only teacher and 046 stage levels
set -e
T=$(dirname "$0"); M=$T/../migrations
ALL=$(mktemp); trap 'rm -f "$ALL"' EXIT
for f in "$M"/0*.sql; do case $f in *001_*) ;; *) echo "\\i $f" >> "$ALL";; esac; done
for mode in before after current; do
  db=zivora_test_$mode
  psql "$@" -q -d postgres -c "set client_min_messages=warning" -c "drop database if exists $db" -c "create database $db" >/dev/null
  psql "$@" -q -d $db -v ON_ERROR_STOP=1 -f "$T/test_supabase_stub.sql" -f "$M/001_initial_schema.sql" >/dev/null
  echo "=== $mode"
  case $mode in
    before)  psql "$@" -q -d $db -f "$T/rls_tests.sql" 2>&1 | grep -oE "(PASS|FAIL) .*" ;;
    after)   psql "$@" -q -d $db -v migration="$M/002_security_fixes.sql" -f "$T/rls_tests.sql" 2>&1 | grep -oE "(PASS|FAIL) .*" ;;
    current) psql "$@" -q -d $db -v migration="$ALL" -f "$T/rls_tests.sql" -f "$T/records_rls_tests.sql" -f "$T/learner_logins_rls_tests.sql" -f "$T/ai_assessments_rls_tests.sql" -f "$T/tutor_sessions_rls_tests.sql" -f "$T/skill_progress_rls_tests.sql" -f "$T/plans_rls_tests.sql" -f "$T/optional_subjects_rls_tests.sql" -f "$T/audit_log_rls_tests.sql" -f "$T/child_details_rls_tests.sql" -f "$T/observations_rls_tests.sql" -f "$T/consent_retention_rls_tests.sql" -f "$T/people_management_rls_tests.sql" -f "$T/admin_privacy_rls_tests.sql" -f "$T/timetable_rls_tests.sql" -f "$T/announcements_rls_tests.sql" -f "$T/admin_levels_rls_tests.sql" -f "$T/fees_rls_tests.sql" -f "$T/parent_results_rls_tests.sql" -f "$T/family_messages_rls_tests.sql" -f "$T/part_four_rls_tests.sql" -f "$T/teacher_ai_work_rls_tests.sql" -f "$T/mastery_decisions_rls_tests.sql" -f "$T/support_journal_rls_tests.sql" -f "$T/learner_projects_rls_tests.sql" -f "$T/learner_notes_rls_tests.sql" -f "$T/resources_rls_tests.sql" -f "$T/workload_rls_tests.sql" -f "$T/assistant_rls_tests.sql" -f "$T/development_rls_tests.sql" -f "$T/seven_levels_tests.sql" -f "$T/attendance_rls_tests.sql" -f "$T/project_photos_rls_tests.sql" -f "$T/parent_assistant_rls_tests.sql" -f "$T/learner_avatars_rls_tests.sql" -f "$T/quran_rls_tests.sql" -f "$T/class_join_links_tests.sql" -f "$T/quran_teacher_rls_tests.sql" -f "$T/learner_stages_rls_tests.sql" 2>&1 | grep -oE "(PASS|FAIL|ERROR).*" ;;
  esac
done
