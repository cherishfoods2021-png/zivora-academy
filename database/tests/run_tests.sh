#!/bin/sh
# Usage: run_tests.sh <psql connection args...>   e.g. run_tests.sh -h /tmp/pg -p 5544 -U postgres
# Builds two fresh test databases: 001 only, and 001 + 002. Prints results for both.
set -e
T=$(dirname "$0"); M=$T/../migrations
for mode in before after; do
  db=zivora_test_$mode
  psql "$@" -q -d postgres -c "set client_min_messages=warning" -c "drop database if exists $db" -c "create database $db" >/dev/null
  psql "$@" -q -d $db -v ON_ERROR_STOP=1 -f "$T/test_supabase_stub.sql" -f "$M/001_initial_schema.sql" >/dev/null
  echo "=== $mode the fixes"
  if [ $mode = after ]; then
    psql "$@" -q -d $db -v migration="$M/002_security_fixes.sql" -f "$T/rls_tests.sql" 2>&1 | grep -oE "(PASS|FAIL) .*"
  else
    psql "$@" -q -d $db -f "$T/rls_tests.sql" 2>&1 | grep -oE "(PASS|FAIL) .*"
  fi
done
