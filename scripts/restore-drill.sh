#!/usr/bin/env bash
# Restore a Zivora backup into an EMPTY database and check every table's rows
# match the counts taken at backup time.
#
#   BACKUP_PASSPHRASE=...  scripts/restore-drill.sh <backup.tar.gz.gpg> <target-db-url>
#
# The target must be a fresh Supabase database (a local `supabase start`, or a
# new project), never the live one. Needs psql and gpg.
set -euo pipefail

BACKUP="${1:?Usage: restore-drill.sh <backup.tar.gz.gpg> <target-db-url>}"
TARGET="${2:?Usage: restore-drill.sh <backup.tar.gz.gpg> <target-db-url>}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE}"
if [ -n "${SUPABASE_DB_URL:-}" ] && [ "$TARGET" = "$SUPABASE_DB_URL" ]; then
  echo "Refusing: the target is the live database." >&2; exit 1
fi
PUBLIC_TABLES="$(psql "$TARGET" -Atc "select count(*) from information_schema.tables where table_schema = 'public'")"
if [ "$PUBLIC_TABLES" != "0" ]; then
  echo "Refusing: the target already has tables in public. Use an empty database." >&2; exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
umask 077
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$BACKUP" 3<<<"$BACKUP_PASSPHRASE" | tar -C "$WORK" -xzf -
echo "Backup taken at $(cat "$WORK/taken-at.txt")"

psql --single-transaction --variable ON_ERROR_STOP=1 --quiet \
  --file "$WORK/roles.sql" \
  --file "$WORK/schema.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$WORK/data.sql" \
  --dbname "$TARGET" > /dev/null

psql "$TARGET" -q -v ON_ERROR_STOP=1 -At -F ' ' -f "$(dirname "$0")/row-counts.sql" > "$WORK/restored-counts.txt"
if diff -u "$WORK/row-counts.txt" "$WORK/restored-counts.txt"; then
  echo "RESTORE DRILL PASSED: $(wc -l < "$WORK/row-counts.txt") tables, every row count matches."
else
  echo "RESTORE DRILL FAILED: row counts differ (see above)." >&2; exit 1
fi
