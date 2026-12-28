#!/usr/bin/env bash
# ZENOVA nightly backup — U (Control Center + licence data). Run as john (docker group).
set -u
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST=/home/john/backups
KEEP_DAYS=14
umask 077
mkdir -p "$DEST"
set -o pipefail

# 1. Control Center database (logical dump)
if docker exec zenova-u-cc-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' | gzip -1 > "$DEST/cc_$STAMP.sql.gz.part"; then
  mv "$DEST/cc_$STAMP.sql.gz.part" "$DEST/cc_$STAMP.sql.gz"
  echo "OK cc_$STAMP.sql.gz $(stat -c%s "$DEST/cc_$STAMP.sql.gz") bytes"
else
  rm -f "$DEST/cc_$STAMP.sql.gz.part"
  echo "FAIL cc dump"
fi

# 2. Licence data volume (SQLite database + files)
if docker run --rm -v zenova-u_license-data:/data:ro alpine:3.20 tar czf - -C /data . > "$DEST/license-data_$STAMP.tar.gz.part"; then
  mv "$DEST/license-data_$STAMP.tar.gz.part" "$DEST/license-data_$STAMP.tar.gz"
  echo "OK license-data_$STAMP.tar.gz $(stat -c%s "$DEST/license-data_$STAMP.tar.gz") bytes"
else
  rm -f "$DEST/license-data_$STAMP.tar.gz.part"
  echo "FAIL license-data archive"
fi

# 3. Checksums
( cd "$DEST" && sha256sum cc_$STAMP.sql.gz license-data_$STAMP.tar.gz > "backup_$STAMP.sha256" 2>/dev/null ) || true
chmod 600 "$DEST"/*_$STAMP.* 2>/dev/null || true

# 4. Retention
find "$DEST" -maxdepth 1 -type f \( -name 'cc_*.sql.gz' -o -name 'license-data_*.tar.gz' -o -name 'backup_*.sha256' \) -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
echo "DONE stamp=$STAMP files=$(ls "$DEST" | grep -c "$STAMP")"
