#!/bin/sh
# Run with PostgreSQL 17 clients and standard libpq PG* settings.
set -eu
umask 077
: "${PGDATABASE:?Choose a database with PGDATABASE}"
: "${2:?Supply backup or restore followed by a private directory}"
case "$1" in
  backup)
    mkdir -m 700 -- "$2"
    pg_dump --format=custom --no-acl --schema=public \
      --exclude-table-data=public.sessions --exclude-table-data=public.tokens \
      --exclude-table-data=public.auth_challenges --file="$2/database.dump"
    pg_restore --list "$2/database.dump" >/dev/null
    (cd "$2" && sha256sum database.dump > SHA256SUMS)
    ;;
  restore)
    # Only accept a trusted snapshot. A dump may contain executable SQL.
    (cd "$2" && sha256sum -c SHA256SUMS)
    test "$(psql -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace")" = 0 ||
      { echo "Choose a new, empty database for recovery" >&2; exit 1; }
    work=$(mktemp -d)
    trap 'rm -f "$work/restore.sql" "$work/objects"; rmdir "$work"' EXIT
    # The target already owns its default schema.
    pg_restore --list "$2/database.dump" | grep -vE ' SCHEMA - public | COMMENT - SCHEMA public ' > "$work/objects"
    pg_restore --use-list="$work/objects" --no-owner --no-acl --file="$work/restore.sql" "$2/database.dump"
    psql -Xq -v ON_ERROR_STOP=1 --single-transaction -f "$work/restore.sql" \
      -c 'DELETE FROM public.sessions; DELETE FROM public.tokens; DELETE FROM public.auth_challenges; DELETE FROM public.authenticators WHERE pending_until IS NOT NULL; SELECT COUNT(*) AS listings FROM public.properties;'
    ;;
  *) echo "Choose backup or restore" >&2; exit 2 ;;
esac
