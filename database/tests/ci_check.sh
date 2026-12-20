#!/bin/sh
# For automatic tests: runs run_tests.sh and fails if any check FAILs or ERRORs
# with the security fixes in place ("after" and "current"). The "before"
# section shows the V23 holes on purpose, so its FAILs are expected.
# Usage: ci_check.sh <psql connection args...>
set -e
OUT=$(mktemp); trap 'rm -f "$OUT"' EXIT
"$(dirname "$0")/run_tests.sh" "$@" > "$OUT" 2>&1 || { cat "$OUT"; echo "run_tests.sh failed"; exit 1; }
cat "$OUT"
BAD=$(sed -n '/^=== after/,$p' "$OUT" | grep -cE '^(FAIL|ERROR)' || true)
PASSED=$(sed -n '/^=== after/,$p' "$OUT" | grep -c '^PASS' || true)
echo "With the security fixes: $PASSED passed, $BAD failed or errored."
[ "$BAD" = "0" ] && [ "$PASSED" -gt 0 ]
