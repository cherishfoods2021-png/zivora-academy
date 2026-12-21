#!/usr/bin/env bash
# The platform owner's tools for families' data rights and retention
# (docs/DATA_PROTECTION.md). Uses the owner-only database functions from
# migration 014. Needs psql and the database connection string.
#
#   SUPABASE_DB_URL=postgresql://... scripts/family-data.sh export <family-id> [out-file]
#       Writes everything Zivora holds about the family as JSON (default
#       zivora-export-<family-id>.json, readable only by you). Send it to the
#       guardian securely and delete your copy afterwards.
#   SUPABASE_DB_URL=... scripts/family-data.sh delete <family-id>
#       Deletes the family, its children, every record, their sign-ins and
#       their audit entries. Asks you to type the family's name first.
#       Take a backup first (docs/BACKUP_AND_RESTORE.md); backups age out in 30 days.
#   SUPABASE_DB_URL=... scripts/family-data.sh retention [--apply]
#       Lists families that left over 12 months ago and audit entries over
#       3 years old. With --apply, deletes them.
set -euo pipefail
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL to the database connection string}"
q() { psql "$SUPABASE_DB_URL" -q -v ON_ERROR_STOP=1 -At "$@"; }
uuid_re='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
need_id() { [[ "${1:-}" =~ $uuid_re ]] || { echo "Give the family id (a UUID)." >&2; exit 2; }; }

case "${1:-}" in
  export)
    need_id "${2:-}"
    out="${3:-zivora-export-$2.json}"
    umask 077
    echo "select jsonb_pretty(public.zivora_export_family(:'fid'::uuid))" | q -v fid="$2" > "$out"
    echo "Wrote $out"
    ;;
  delete)
    need_id "${2:-}"
    name="$(echo "select name from public.family_groups where id = :'fid'::uuid" | q -v fid="$2")"
    [ -n "$name" ] || { echo "No family with that id." >&2; exit 1; }
    echo "This permanently deletes the family \"$name\", its children and all their records."
    read -r -p "Type the family's name to confirm: " typed
    [ "$typed" = "$name" ] || { echo "Names don't match. Nothing deleted."; exit 1; }
    echo "select jsonb_pretty(public.zivora_delete_family(:'fid'::uuid))" | q -v fid="$2"
    ;;
  retention)
    if [ "${2:-}" = "--apply" ]; then
      q -c "select jsonb_pretty(public.zivora_purge_expired(true))"
    else
      q -c "select jsonb_pretty(public.zivora_purge_expired(false))"
      echo "(Dry run. Add --apply to delete.)"
    fi
    ;;
  *) sed -n '2,17p' "$0"; exit 2 ;;
esac
