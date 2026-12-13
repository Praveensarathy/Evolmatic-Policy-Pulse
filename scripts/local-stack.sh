#!/usr/bin/env bash
# Local development stack: PostgreSQL 16 + GoTrue (the real Supabase login server).
# NOT for production. Production uses a Supabase project.
# Usage: scripts/local-stack.sh up | down | reset | status
#   up    start everything, apply migrations (safe to repeat)
#   reset drop and recreate the local dev database, then up
set -euo pipefail
cd "$(dirname "$0")/.."
GOTRUE_BIN=${GOTRUE_BIN:-/var/tmp/pp-local/gotrue}
STATE=/var/tmp/pp-local
DB=policypulse_dev
DBPORT=${PP_PGPORT:-54329}
AUTH_PORT=${PP_AUTH_PORT:-9999}
# GoTrue connects as its own role whose search path is the auth schema, as in real Supabase.
export DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:$DBPORT/$DB?sslmode=disable"

# Development-only secrets. Never use these anywhere real.
export GOTRUE_JWT_SECRET="local-dev-only-jwt-secret-0123456789abcdef"
export GOTRUE_DB_DRIVER=postgres DB_NAMESPACE=auth GOTRUE_DB_NAMESPACE=auth
export GOTRUE_API_HOST=127.0.0.1 PORT=$AUTH_PORT API_EXTERNAL_URL="http://127.0.0.1:$AUTH_PORT"
export GOTRUE_SITE_URL="http://localhost:3000"
export GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated
export GOTRUE_JWT_ADMIN_ROLES="service_role"
export GOTRUE_DISABLE_SIGNUP=true GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true
export GOTRUE_LOG_LEVEL=warn

psql_() { psql -h 127.0.0.1 -p "$DBPORT" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

case "${1:-up}" in
  up)
    scripts/local-db.sh start
    psql_ -d postgres -tc "select 1 from pg_database where datname='$DB'" | grep -q 1 || psql_ -d postgres -c "create database $DB"
    psql_ -d $DB <<'SQL'
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
do $$ begin create role supabase_auth_admin login superuser; exception when duplicate_object then null; end $$;
alter role supabase_auth_admin set search_path = auth;
create schema if not exists auth;
grant usage on schema public, auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
SQL
    "$GOTRUE_BIN" migrate >/dev/null 2>&1 || { echo "gotrue migrate failed"; "$GOTRUE_BIN" migrate 2>&1 | tail -5; exit 1; }
    psql_ -d $DB -c "grant select on auth.users to service_role" 
    for f in supabase/migrations/*.sql; do psql_ -d $DB -f "$f" >/dev/null; done
    if ! curl -s "http://127.0.0.1:$AUTH_PORT/health" >/dev/null 2>&1; then
      nohup "$GOTRUE_BIN" serve > "$STATE/gotrue.log" 2>&1 &
      for i in $(seq 1 30); do curl -s "http://127.0.0.1:$AUTH_PORT/health" >/dev/null 2>&1 && break; sleep 0.5; done
    fi
    echo "stack up: database $DB on $DBPORT, auth on $AUTH_PORT" ;;
  down)
    pkill -f "$GOTRUE_BIN serve" 2>/dev/null || true
    scripts/local-db.sh stop || true ;;
  reset)
    pkill -f "$GOTRUE_BIN serve" 2>/dev/null || true
    scripts/local-db.sh start
    psql_ -d postgres -c "drop database if exists $DB with (force)"
    exec "$0" up ;;
  status)
    scripts/local-db.sh status; curl -s "http://127.0.0.1:$AUTH_PORT/health" ; echo ;;
esac
