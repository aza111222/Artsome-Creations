#!/usr/bin/env bash
# Runs migrations and pgTAP tests on a throwaway Postgres (Linux, no Docker needed).
# Needs: postgresql and pgtap packages. Run as root or as a user allowed to run initdb.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
work="$(mktemp -d)"
cp -r "$root/supabase" "$root/scripts/db-test/supabase-shim.sql" "$work/"

as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
if [ "$(id -u)" = 0 ]; then chown -R postgres "$work"; fi
cleanup() { as_pg "$bin/pg_ctl" -D "$work/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT
cd "$work"

as_pg "$bin/initdb" -D "$work/data" -U postgres --auth=trust >/dev/null
as_pg "$bin/pg_ctl" -D "$work/data" -o "-k $work -c listen_addresses=''" -l "$work/log" -w start >/dev/null
sql() { as_pg psql -X -q -h "$work" -U postgres -v ON_ERROR_STOP=1 "$@"; }

sql -f supabase-shim.sql
for file in supabase/migrations/*.sql; do sql -1 -f "$file"; done

failed=0
for file in supabase/tests/database/*.test.sql; do
  out="$(sql -At -f "$file" 2>&1)" || failed=1
  echo "$out"
  if echo "$out" | grep -qE '^(not ok|# Looks like)|ERROR'; then failed=1; fi
done
[ "$failed" = 0 ] && echo "DATABASE TESTS PASSED" || { echo "DATABASE TESTS FAILED"; exit 1; }
