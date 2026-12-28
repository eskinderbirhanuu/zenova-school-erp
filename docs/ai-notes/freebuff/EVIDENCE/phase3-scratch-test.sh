#!/usr/bin/env bash
# Phase 3 scratch test: run the break-glass reset CLI against a COPY of the
# school database (pre-deploy dump) and check the result. No live data touched.
set -u
IMG=zenova/backend:deploy-20261227-b88db0c
SP=/home/p/deploy-b88db0c/backend/scripts/reset_admin_password.py
DUMP=$(ls -t /home/p/backups/school_pre_deploy_*.sql | head -1)
BASE_ENV="-e PYTHONPATH=/app -e DATABASE_URL=postgresql://scratch:scratchpw@fb-p3-db:5432/scratch -e REDIS_URL=redis://fb-p3-redis:6379/0"
cleanup() {
  docker rm -f fb-p3-backend fb-p3-db fb-p3-redis >/dev/null 2>&1
  docker volume rm fb-p3-data >/dev/null 2>&1
  docker network rm fb-p3-net >/dev/null 2>&1
}
trap cleanup EXIT
echo "image=$IMG dump=$DUMP"
docker network create fb-p3-net >/dev/null 2>&1
docker volume create fb-p3-data >/dev/null
docker run -d --name fb-p3-db --network fb-p3-net -e POSTGRES_PASSWORD=scratchpw -e POSTGRES_USER=scratch -e POSTGRES_DB=scratch postgres:16-alpine >/dev/null
docker run -d --name fb-p3-redis --network fb-p3-net redis:7-alpine >/dev/null
ok=0
for i in $(seq 1 60); do
  if docker exec fb-p3-db psql -U scratch -d scratch -Atc "select 1" >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
echo "pg_ready=$ok"
docker cp "$DUMP" fb-p3-db:/tmp/dump.sql >/dev/null
ROLES=$(docker exec fb-p3-db sh -c "grep -oE 'OWNER TO [A-Za-z0-9_\"]+' /tmp/dump.sql | sed 's/OWNER TO //; s/\"//g' | sort -u | grep -v '^postgres$' | grep -v '^scratch$'" | tr '\n' ' ')
echo "roles_in_dump=$ROLES"
for r in $ROLES; do
  docker exec fb-p3-db psql -U scratch -d scratch -q -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='$r') THEN CREATE ROLE \"$r\" LOGIN; END IF; END \$\$;" >/dev/null 2>&1
done
if docker exec fb-p3-db psql -v ON_ERROR_STOP=1 -q -U scratch -d scratch -f /tmp/dump.sql >/dev/null 2>/tmp/fb-p3-err.txt; then echo "restore=OK"; else echo "restore_errors=$(head -3 /tmp/fb-p3-err.txt | tr '\n' ' ')"; fi
docker exec fb-p3-db psql -U scratch -d scratch -Atc "select 'tables='||count(*) from pg_tables where schemaname='public'"
docker exec fb-p3-db psql -U scratch -d scratch -Atc "select 'users_before='||count(*) from users"
echo "--- CLI run (scratch) ---"
docker run --rm --network fb-p3-net -v fb-p3-data:/data -v "$SP:/tmp/reset.py:ro" $BASE_ENV --entrypoint sh "$IMG" -c "cd /app && python /tmp/reset.py --email fb-test-recover@zenova.test --role ADMIN --quiet --output /data/OWNER_HANDOVER.txt" 2>&1 | tail -3
docker run --rm -v fb-p3-data:/data alpine sh -c 'stat -c "handover_mode=%a owner=%U" /data/OWNER_HANDOVER.txt; echo handover_password_lines=$(grep -c "^Password:" /data/OWNER_HANDOVER.txt)'
PW=$(docker run --rm -v fb-p3-data:/data alpine sh -c 'sed -n "s/^Password: //p" /data/OWNER_HANDOVER.txt')
echo "--- DB checks ---"
docker run --rm --network fb-p3-net -e FB_PW="$PW" $BASE_ENV --entrypoint sh "$IMG" -c 'cd /app && python - <<PY
import os
from app.database import SessionLocal
from app.models.user import User, PasswordHistory
from app.core.security import verify_password
from sqlalchemy import text
db = SessionLocal()
u = db.query(User).filter(User.email == "fb-test-recover@zenova.test").first()
print("user_found", u is not None)
if u:
    print("pw_matches_handover", verify_password(os.environ["FB_PW"], u.hashed_password))
    print("must_change_password", u.must_change_password, "mfa_enabled", u.mfa_enabled, "is_active", u.is_active)
    print("password_history_rows", db.query(PasswordHistory).filter(PasswordHistory.user_id == u.id).count())
print("audit_reset_rows", db.execute(text("select count(*) from audit_logs where action=\x27ADMIN_PASSWORD_RESET\x27")).scalar())
PY' 2>&1 | tail -6
echo "--- reset again: old password must stop working ---"
docker run --rm --network fb-p3-net -v fb-p3-data:/data -v "$SP:/tmp/reset.py:ro" $BASE_ENV --entrypoint sh "$IMG" -c "cd /app && python /tmp/reset.py --email fb-test-recover@zenova.test --role ADMIN --quiet --output /data/OWNER_HANDOVER.txt" 2>&1 | tail -2
PW2=$(docker run --rm -v fb-p3-data:/data alpine sh -c 'sed -n "s/^Password: //p" /data/OWNER_HANDOVER.txt')
docker run --rm --network fb-p3-net -e FB_PW="$PW" -e FB_PW2="$PW2" $BASE_ENV --entrypoint sh "$IMG" -c 'cd /app && python - <<PY
import os
from app.database import SessionLocal
from app.models.user import User
from app.core.security import verify_password
db = SessionLocal()
u = db.query(User).filter(User.email == "fb-test-recover@zenova.test").first()
print("new_pw_matches", verify_password(os.environ["FB_PW2"], u.hashed_password), "old_pw_rejected", not verify_password(os.environ["FB_PW"], u.hashed_password))
PY' 2>&1 | tail -2
echo "P3_SCRATCH_DONE"
