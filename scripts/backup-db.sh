#!/usr/bin/env bash
# Back up the Zivora database into one encrypted file.
#
#   SUPABASE_DB_URL=postgresql://...  BACKUP_PASSPHRASE=...  scripts/backup-db.sh [out-dir]
#
# Needs the Supabase CLI (runs pg_dump in Docker), psql and gpg.
# Writes zivora-backup-<UTC time>.tar.gz.gpg. The file holds children's
# records, so it is always encrypted: keep the passphrase somewhere other
# than the backup (for example a password manager).
set -euo pipefail

: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL to the database connection string}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE}"
SUPABASE="${SUPABASE_CLI:-supabase}"
OUT_DIR="${1:-.}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
umask 077

# The three files Supabase's own backup guide uses.
$SUPABASE db dump --db-url "$SUPABASE_DB_URL" -f "$WORK/roles.sql" --role-only
$SUPABASE db dump --db-url "$SUPABASE_DB_URL" -f "$WORK/schema.sql"
$SUPABASE db dump --db-url "$SUPABASE_DB_URL" -f "$WORK/data.sql" --use-copy --data-only \
  -x "storage.buckets_vectors" -x "storage.vector_indexes"

# Row counts at backup time, so a restore drill can prove nothing is missing.
psql "$SUPABASE_DB_URL" -q -v ON_ERROR_STOP=1 -At -F ' ' -f "$(dirname "$0")/row-counts.sql" > "$WORK/row-counts.txt"
echo "$STAMP" > "$WORK/taken-at.txt"

mkdir -p "$OUT_DIR"
OUT="$OUT_DIR/zivora-backup-$STAMP.tar.gz.gpg"
tar -C "$WORK" -czf - roles.sql schema.sql data.sql row-counts.txt taken-at.txt \
  | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "$OUT" 3<<<"$BACKUP_PASSPHRASE"
echo "Backup written: $OUT"
cat "$WORK/row-counts.txt"
