#!/usr/bin/env bash
# Restore drill: restore the newest pre-deploy dump into a scratch Postgres and
# compare per-table row counts with the live database. Read-only on live.
set -u
LIVE="$1"; DUMP_GLOB="$2"; SCRATCH="fb-restore-$$"
DUMP=$(ls -t $DUMP_GLOB | head -1)
echo "host=$(hostname) live_container=$LIVE dump=$DUMP size=$(stat -c%s "$DUMP")"
docker rm -f "$SCRATCH" >/dev/null 2>&1
docker run -d --name "$SCRATCH" -e POSTGRES_PASSWORD=scratchpw -e POSTGRES_USER=scratch -e POSTGRES_DB=scratch postgres:16-alpine >/dev/null || { echo "RESULT=FAIL cannot start scratch"; exit 1; }
for i in $(seq 1 40); do docker exec "$SCRATCH" pg_isready -U scratch -d scratch >/dev/null 2>&1 && break; sleep 1; done
docker cp "$DUMP" "$SCRATCH:/tmp/dump.sql" >/dev/null
# A plain pg_dump does not carry cluster roles; create the owner roles named in the dump.
ROLES=$(docker exec "$SCRATCH" sh -c "grep -oE 'OWNER TO [A-Za-z0-9_\"]+' /tmp/dump.sql | sed 's/OWNER TO //; s/\"//g' | sort -u | grep -v '^postgres$' | grep -v '^scratch$'" | tr '\n' ' ')
echo "roles_in_dump=$ROLES"
for r in $ROLES; do
  docker exec "$SCRATCH" psql -U scratch -d scratch -q -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='$r') THEN CREATE ROLE \"$r\" LOGIN; END IF; END \$\$;" >/dev/null 2>&1
done
RESTORE_LOG=/tmp/fb-restore-err.txt
docker exec "$SCRATCH" psql -v ON_ERROR_STOP=1 -q -U scratch -d scratch -f /tmp/dump.sql >/dev/null 2>"$RESTORE_LOG" || { echo "RESTORE_ERRORS:"; head -20 "$RESTORE_LOG"; }
live_tables=$(docker exec "$LIVE" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "select tablename from pg_tables where schemaname='"'"'public'"'"' order by 1"')
mismatch=0; total_tables=0
for t in $live_tables; do
  total_tables=$((total_tables+1))
  lc=$(docker exec "$LIVE" sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc 'select count(*) from \"$t\"'" 2>/dev/null)
  sc=$(docker exec "$SCRATCH" psql -U scratch -d scratch -Atc "select count(*) from \"$t\"" 2>/dev/null)
  if [ "$lc" != "$sc" ]; then mismatch=$((mismatch+1)); echo "MISMATCH $t live=$lc restore=$sc"; else echo "ok $t=$lc"; fi
done
echo "tables=$total_tables mismatches=$mismatch"
[ "$mismatch" = "0" ] && echo "RESULT=PASS" || echo "RESULT=FAIL"
docker rm -f "$SCRATCH" >/dev/null 2>&1
