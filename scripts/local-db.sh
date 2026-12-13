#!/usr/bin/env bash
# Local PostgreSQL 16 for development and tests. NOT used in production (Supabase is).
# Usage: scripts/local-db.sh start | stop | status
set -euo pipefail
PGBIN=/usr/lib/postgresql/16/bin
DATA=${PP_PGDATA:-/var/tmp/policypulse-pg}
PORT=${PP_PGPORT:-54329}
run() { if [ "$(id -u)" = "0" ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }

case "${1:-}" in
  start)
    if [ ! -d "$DATA/base" ]; then
      mkdir -p "$DATA"; chown postgres:postgres "$DATA" 2>/dev/null || true
      run "$PGBIN/initdb -D $DATA -A trust -U postgres >/dev/null"
    fi
    if run "$PGBIN/pg_isready -p $PORT -h 127.0.0.1" >/dev/null 2>&1; then echo "already running on $PORT"; exit 0; fi
    run "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp -c listen_addresses=127.0.0.1' -l $DATA/log.txt -w start" >/dev/null
    echo "started on $PORT" ;;
  stop)   run "$PGBIN/pg_ctl -D $DATA -m fast stop" ;;
  status) run "$PGBIN/pg_isready -p $PORT -h 127.0.0.1" ;;
  *) echo "usage: $0 start|stop|status"; exit 1 ;;
esac
