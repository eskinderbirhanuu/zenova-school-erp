#!/usr/bin/env bash
# ZENOVA nightly backup — S (school DB + server-data + uploads). Run as p (docker group).
set -u
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST=/home/p/backups
KEEP_DAYS=14
umask 077
mkdir -p "$DEST"
set -o pipefail

# 1. School database (logical dump)
if docker exec zenova-school1-db-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' | gzip -1 > "$DEST/school_$STAMP.sql.gz.part"; then
  mv "$DEST/school_$STAMP.sql.gz.part" "$DEST/school_$STAMP.sql.gz"
  echo "OK school_$STAMP.sql.gz $(stat -c%s "$DEST/school_$STAMP.sql.gz") bytes"
else
  rm -f "$DEST/school_$STAMP.sql.gz.part"
  echo "FAIL school dump"
fi

# 2. Volumes (server data + uploads), read-only
for v in zenova-school1_server-data zenova-school1_uploads; do
  short=${v#zenova-school1_}
  if docker run --rm -v "$v":/data:ro alpine:3.20 tar czf - -C /data . > "$DEST/${short}_$STAMP.tar.gz.part"; then
    mv "$DEST/${short}_$STAMP.tar.gz.part" "$DEST/${short}_$STAMP.tar.gz"
    echo "OK ${short}_$STAMP.tar.gz $(stat -c%s "$DEST/${short}_$STAMP.tar.gz") bytes"
  else
    rm -f "$DEST/${short}_$STAMP.tar.gz.part"
    echo "FAIL ${short} archive"
  fi
done

# 3. Checksums
( cd "$DEST" && sha256sum school_$STAMP.sql.gz server-data_$STAMP.tar.gz uploads_$STAMP.tar.gz > "backup_$STAMP.sha256" 2>/dev/null ) || true
chmod 600 "$DEST"/*_$STAMP.* 2>/dev/null || true

# 4. Retention
find "$DEST" -maxdepth 1 -type f \( -name 'school_*.sql.gz' -o -name 'server-data_*.tar.gz' -o -name 'uploads_*.tar.gz' -o -name 'backup_*.sha256' \) -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
echo "DONE stamp=$STAMP files=$(ls "$DEST" | grep -c "$STAMP")"
