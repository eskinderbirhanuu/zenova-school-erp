import os
import json
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone, timedelta
from typing import Optional
from app.config import settings
from app.core.constants import BACKUP_RETENTION_HOURLY, BACKUP_RETENTION_DAILY, BACKUP_RETENTION_WEEKLY
from app.utils.circuit_breaker import CircuitBreaker

BACKUP_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "backups")
_cloud_backup_breaker = CircuitBreaker("cloud_backup", failure_threshold=3, recovery_timeout=120)
MANIFEST_PATH = os.path.join(BACKUP_DIR, "manifest.json")
os.makedirs(BACKUP_DIR, exist_ok=True)


def _load_manifest() -> list:
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, "r") as f:
            return json.load(f)
    return []


def _save_manifest(entries: list):
    with open(MANIFEST_PATH, "w") as f:
        json.dump(entries, f, indent=2, default=str)


def _encrypt_file(filepath: str, recipient_key: Optional[str] = None) -> str:
    """Encrypt a file using age (modern) or GPG.
    
    Uses age if available (preferred), falls back to GPG.
    If neither is available and no recipient_key is set, returns unencrypted.
    """
    encrypted_path = filepath + ".age"

    if recipient_key:
        # Try age
        age_path = shutil.which("age")
        if age_path:
            result = subprocess.run(
                [age_path, "-r", recipient_key, "-o", encrypted_path, filepath],
                capture_output=True, text=True,
            )
            if result.returncode == 0:
                os.remove(filepath)
                return encrypted_path

        # Fallback to GPG
        gpg_path = shutil.which("gpg")
        if gpg_path:
            result = subprocess.run(
                [gpg_path, "--yes", "--batch", "--trust-model", "always",
                 "-r", recipient_key, "--encrypt", "--output", encrypted_path, filepath],
                capture_output=True, text=True,
            )
            if result.returncode == 0:
                os.remove(filepath)
                return encrypted_path

    # No encryption available or key not set
    return filepath


def _upload_to_cloud(filepath: str) -> bool:
    """Upload backup to cloud storage. Supports S3-compatible and rclone."""
    if not settings.backup_cloud_url:
        return False

    import urllib.request
    import urllib.parse

    try:
        url = f"{settings.backup_cloud_url.rstrip('/')}/{os.path.basename(filepath)}"
        # Security: never send Basic credentials over plain HTTP (cleartext on the wire)
        # unless the operator explicitly opts in via BACKUP_CLOUD_ALLOW_HTTP.
        if url.startswith("http://") and not getattr(settings, "backup_cloud_allow_http", False):
            import logging
            logging.getLogger(__name__).warning(
                "Cloud backup skipped: BACKUP_CLOUD_URL uses plain HTTP — set an https:// URL "
                "(or BACKUP_CLOUD_ALLOW_HTTP=true if you accept the risk) to avoid leaking credentials"
            )
            return False
        if settings.backup_cloud_access_key and settings.backup_cloud_secret_key:
            # Simple HTTP PUT with auth headers
            import base64
            auth_str = f"{settings.backup_cloud_access_key}:{settings.backup_cloud_secret_key}"
            auth_bytes = base64.b64encode(auth_str.encode()).decode()

            with open(filepath, "rb") as f:
                data = f.read()

            def _do_upload():
                req = urllib.request.Request(
                    url,
                    data=data,
                    method="PUT",
                    headers={
                        "Authorization": f"Basic {auth_bytes}",
                        "Content-Type": "application/octet-stream",
                    },
                )
                with urllib.request.urlopen(req, timeout=60):
                    pass

            _cloud_backup_breaker.call(_do_upload)
        else:
            # Try rclone
            rclone_path = shutil.which("rclone")
            if rclone_path:
                dest = settings.backup_cloud_url
                result = subprocess.run(
                    [rclone_path, "copy", filepath, dest],
                    capture_output=True, text=True, timeout=120,
                )
                return result.returncode == 0
            return False

        return True
    except Exception:
        return False


STATUS_FILE = "last_status.json"


def _status_path() -> str:
    return os.path.join(BACKUP_DIR, STATUS_FILE)


def _load_status() -> dict:
    try:
        with open(_status_path(), "r") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _record_status(ok: bool, error: Optional[str] = None, filename: Optional[str] = None) -> None:
    """Persist the outcome of the last backup attempt so failures are visible
    immediately (admin UI, /health, fleet heartbeat) instead of only after 24 h."""
    state = _load_status()
    now = datetime.now(timezone.utc).isoformat()
    if ok:
        state["last_success_at"] = now
        state["last_failure"] = None
    else:
        state["last_failure"] = {"at": now, "error": (error or "unknown")[:500], "filename": filename}
    try:
        with open(_status_path(), "w") as f:
            json.dump(state, f, indent=2)
    except OSError:
        import logging
        logging.getLogger(__name__).error("Could not persist backup status file", exc_info=True)


def _pg_dump_url(db_url: str) -> str:
    """Return a pg_dump connection URL with the password removed (it is passed via PGPASSWORD).
    The port is kept only when present: the old code produced 'host:None' when it was absent."""
    from urllib.parse import urlparse
    parsed = urlparse(db_url)
    host = parsed.hostname or ""
    netloc = f"{parsed.username}@{host}" if parsed.username else host
    if parsed.port:
        netloc += f":{parsed.port}"
    out = f"{parsed.scheme}://{netloc}{parsed.path}"
    if parsed.query:
        out += f"?{parsed.query}"
    return out


def create_backup(encrypt: Optional[bool] = None) -> dict:
    """Create a backup. Any failure is recorded (see backup_status) and re-raised.

    Never silently downgrades: if encryption was requested and cannot be completed,
    the plaintext file is removed and the attempt fails.
    """
    try:
        entry = _create_backup_impl(encrypt)
    except Exception as exc:
        _record_status(False, error=str(exc), filename=None)
        raise
    _record_status(True, filename=entry.get("filename"))
    return entry


def _create_backup_impl(encrypt: Optional[bool] = None) -> dict:
    now = datetime.now(timezone.utc)
    # microseconds: a pre-restore snapshot taken in the same second must NEVER
    # overwrite the backup file that is about to be restored
    filename = f"zenova_backup_{now.strftime('%Y%m%d_%H%M%S_%f')}.sql"
    filepath = os.path.join(BACKUP_DIR, filename)
    pg_dump_path = shutil.which("pg_dump")

    if pg_dump_path:
        db_url = settings.database_url
        pgpassword = None
        cmd_parts = [pg_dump_path, "--no-owner", "--no-acl", "-f", filepath]
        if db_url.startswith("postgresql://") or db_url.startswith("postgres://"):
            from urllib.parse import urlparse
            parsed = urlparse(db_url)
            pgpassword = parsed.password
            cmd = cmd_parts + [_pg_dump_url(db_url)]
        else:
            cmd = cmd_parts + [db_url]
        env = os.environ.copy()
        if pgpassword:
            env["PGPASSWORD"] = pgpassword
        result = subprocess.run(cmd, capture_output=True, text=True, env=env)
        if result.returncode != 0:
            raise RuntimeError(f"pg_dump failed: {result.stderr}")
        size = os.path.getsize(filepath)
    else:
        # No pg_dump available: write a REAL data dump (every table, every row) so this
        # file is actually restorable — the old placeholder contained no data at all.
        filepath_safe = filepath + ".json"
        _create_json_backup(filepath_safe)
        size = os.path.getsize(filepath_safe)
        filepath = filepath_safe

    # Encrypt if requested. SECURITY: never leave a plaintext backup behind when
    # encryption was requested but could not be completed.
    encrypt = encrypt if encrypt is not None else settings.backup_encrypt_enabled
    if encrypt:
        original_path = filepath
        if not settings.backup_encryption_key:
            if os.path.exists(original_path):
                os.remove(original_path)
            raise RuntimeError("Backup encryption requested but BACKUP_ENCRYPTION_KEY is not set; unencrypted backup removed")
        filepath = _encrypt_file(filepath, settings.backup_encryption_key)
        if filepath == original_path:
            if os.path.exists(original_path):
                os.remove(original_path)
            raise RuntimeError("Backup encryption requested but could not be completed (age/gpg unavailable or failed); unencrypted backup removed")
        size = os.path.getsize(filepath)

    entry = {
        "filename": os.path.basename(filepath),
        "created_at": now.isoformat(),
        "size_bytes": size,
        "size_display": _format_size(size),
        "encrypted": bool(encrypt and settings.backup_encryption_key and filepath.endswith((".age", ".gpg"))),
        "format": "json" if filepath.endswith(".json") else "pg_dump",
        "checksum_sha256": _file_checksum(filepath),
        # None = no cloud target configured; True/False = result of the upload attempt
        "cloud_uploaded": None,
    }

    # Upload to cloud after a successful local backup. The result is recorded: a
    # failed upload used to be swallowed, so the admin could never see it.
    if settings.backup_cloud_url:
        entry["cloud_uploaded"] = bool(_upload_to_cloud(filepath))
        if not entry["cloud_uploaded"]:
            import logging
            logging.getLogger(__name__).error("Cloud upload of backup %s FAILED", entry["filename"])

    manifest = _load_manifest()
    manifest.append(entry)
    _save_manifest(manifest)

    entry.pop("size_bytes", None)

    _apply_rotation()

    return entry


def _file_checksum(filepath: str) -> str:
    import hashlib
    sha = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            sha.update(chunk)
    return sha.hexdigest()


def _json_serializer(value):
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _create_json_backup(filepath: str) -> None:
    """Dump every table's rows into a self-describing JSON file (portable fallback
    when pg_dump is unavailable). Values are ISO/string-encoded and are coerced back
    by the database on restore."""
    from sqlalchemy import create_engine, inspect as sql_inspect
    engine = create_engine(settings.database_url)
    insp = sql_inspect(engine)
    tables = {}
    with engine.connect() as conn:
        for table_name in sorted(insp.get_table_names()):
            cols = [c["name"] for c in insp.get_columns(table_name)]
            result = conn.exec_driver_sql(
                f'SELECT {", ".join(chr(34) + c + chr(34) for c in cols)} FROM "{table_name}"'
            )
            rows = [dict(zip(cols, row)) for row in result.fetchall()]
            tables[table_name] = {"columns": cols, "row_count": len(rows), "rows": rows}
    payload = {
        "format": "zenova-json-backup",
        "version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "table_count": len(tables),
        "row_count": sum(t["row_count"] for t in tables.values()),
        "tables": tables,
    }
    with open(filepath, "w") as f:
        json.dump(payload, f, default=_json_serializer)


def verify_backup(filename: str, verify_db: bool = False) -> dict:
    """Verify a backup file: exists, checksum matches the manifest, and (for JSON
    backups) fully restores into a throwaway in-memory database with row counts.

    verify_db=True additionally restores pg_dump files via psql into a temporary
    database named by BACKUP_VERIFY_DB_URL (ops-managed; off by default).
    """
    filepath = os.path.join(BACKUP_DIR, filename)
    if not os.path.exists(filepath):
        return {"ok": False, "reason": "file_missing"}

    manifest = {e["filename"]: e for e in _load_manifest()}
    entry = manifest.get(filename)
    checksum = _file_checksum(filepath)
    if entry and entry.get("checksum_sha256") and entry["checksum_sha256"] != checksum:
        return {"ok": False, "reason": "checksum_mismatch", "expected": entry["checksum_sha256"], "actual": checksum}

    result = {"ok": True, "checksum_sha256": checksum, "format": entry.get("format") if entry else "unknown"}

    if filename.endswith(".json"):
        try:
            with open(filepath, "r") as f:
                payload = json.load(f)
            if payload.get("format") != "zenova-json-backup":
                return {"ok": False, "reason": "unknown_json_format"}
            from sqlalchemy import create_engine
            from sqlalchemy.pool import StaticPool
            from app.database import Base
            engine = create_engine(
                "sqlite:///:memory:",
                connect_args={"check_same_thread": False},
                poolclass=StaticPool,
            )
            Base.metadata.create_all(engine)  # real schema so the test-restore is meaningful
            loaded = _restore_json_into_engine(payload, engine)
            result.update({
                "tables": payload.get("table_count"),
                "rows": payload.get("row_count"),
                "test_restore_rows": loaded,
            })
        except Exception as exc:
            return {"ok": False, "reason": "json_restore_failed", "detail": str(exc)[:300]}
    else:
        # pg_dump file: sanity check it is a readable SQL dump, not empty/garbage
        with open(filepath, "rb") as f:
            head = f.read(4096)
        if len(head) == 0:
            return {"ok": False, "reason": "empty_file"}
        result["looks_like_sql"] = b"--" in head or b"CREATE" in head.upper() or b"INSERT" in head.upper()
    return result


def _restore_json_into_engine(payload: dict, engine) -> dict:
    """Load a zenova-json-backup payload into the given engine.

    Tables present in BOTH the backup and the target are cleared first (a restore
    replaces content — the caller takes a pre-restore snapshot first). Returns
    per-table loaded row counts plus a "_skipped" map for tolerated row errors.
    """
    from sqlalchemy import inspect as sql_inspect, text
    insp = sql_inspect(engine)
    target_tables = set(insp.get_table_names())
    loaded: dict = {}
    skipped: dict = {}
    with engine.begin() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys=OFF")
        for table_name, table in payload["tables"].items():
            cols = table["columns"]
            rows = table["rows"]
            if table_name not in target_tables:
                skipped[table_name] = f"table missing in target schema ({len(rows)} rows not restored)"
                continue
            # SECURITY (F-06): column names come from the backup file and are used as SQL
            # identifiers. Only columns that exist in the target table are accepted.
            target_cols = {c["name"] for c in insp.get_columns(table_name)}
            if not all(isinstance(c, str) and c in target_cols for c in cols):
                skipped[table_name] = "backup columns do not match target schema; table not restored"
                continue
            # clear existing content so the restore is faithful
            conn.exec_driver_sql(f'DELETE FROM "{table_name}"')
            if not rows:
                loaded[table_name] = 0
                continue
            col_list = ", ".join(f'"{c}"' for c in cols)
            placeholders = ", ".join([":%s" % c for c in cols])
            insert_sql = text(f'INSERT INTO "{table_name}" ({col_list}) VALUES ({placeholders})')
            ok = 0
            for row in rows:
                params = {c: row.get(c) for c in cols}
                try:
                    conn.execute(insert_sql, params)
                    ok += 1
                except Exception:
                    # Row-level tolerance: keep restoring; record the failure count.
                    skipped[table_name] = skipped.get(table_name, 0)
                    if isinstance(skipped[table_name], int):
                        skipped[table_name] += 1
                    else:
                        skipped[table_name] = 1
            loaded[table_name] = ok
    loaded["_skipped"] = skipped
    return loaded


def restore_backup(filename: str, created_by: str = "system", confirm: bool = False) -> dict:
    """Restore a backup into the CURRENT database.

    Safety rails:
      1. refuses to run without confirm=True (CLI prompt or API body flag);
      2. takes a pre-restore safety snapshot first (so a bad restore is reversible);
      3. runs a post-restore health check and returns its results.
    """
    if not confirm:
        raise RuntimeError("Restore refused: this is destructive. Pass confirm=True to proceed.")

    filepath = os.path.join(BACKUP_DIR, filename)
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Backup file not found: {filename}")

    # 1) pre-restore safety snapshot
    safety = create_backup()
    safety_note = f"Pre-restore snapshot: {safety.get('filename')}"

    # 2) restore
    from sqlalchemy import create_engine
    engine = create_engine(settings.database_url)
    if filename.endswith(".json"):
        with open(filepath, "r") as f:
            payload = json.load(f)
        if payload.get("format") != "zenova-json-backup":
            raise ValueError("Not a zenova JSON backup file")
        loaded = _restore_json_into_engine(payload, engine)
    elif filename.endswith((".age", ".gpg")):
        decrypted = _decrypt_to_temp(filepath)
        try:
            if decrypted.endswith(".json"):
                with open(decrypted, "r") as f:
                    payload = json.load(f)
                loaded = _restore_json_into_engine(payload, engine)
            else:
                _restore_sql_via_psql(decrypted)
                loaded = {"pg_dump": "restored via psql"}
        finally:
            if os.path.exists(decrypted):
                os.remove(decrypted)
    else:
        _restore_sql_via_psql(filepath)
        loaded = {"pg_dump": "restored via psql"}

    # 3) post-restore health check
    health = _post_restore_health_check(engine)
    return {"restored": filename, "pre_restore_snapshot": safety.get("filename"), "loaded": loaded, "health": health, "note": safety_note}


def _decrypt_to_temp(filepath: str) -> str:
    """Decrypt an .age/.gpg backup to a temp file (requires the respective tool)."""
    tmp = tempfile.mktemp(suffix=".json" if ".json" in os.path.basename(filepath) else ".sql")
    if filepath.endswith(".age"):
        age_path = shutil.which("age")
        if not age_path:
            raise RuntimeError("age is not installed — cannot decrypt this backup")
        with open(filepath, "rb") as fin, open(tmp, "wb") as fout:
            result = subprocess.run([age_path, "-d"], stdin=fin, stdout=fout, capture_output=True)
        if result.returncode != 0:
            raise RuntimeError("age decryption failed")
        return tmp
    gpg_path = shutil.which("gpg")
    if not gpg_path:
        raise RuntimeError("gpg is not installed — cannot decrypt this backup")
    result = subprocess.run([gpg_path, "--yes", "--batch", "--decrypt", "--output", tmp, filepath],
                            capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError("gpg decryption failed")
    return tmp


def _restore_sql_via_psql(sql_path: str) -> None:
    psql_path = shutil.which("psql")
    if not psql_path:
        raise RuntimeError("psql is not installed — cannot restore a pg_dump file")
    db_url = settings.database_url
    if not (db_url.startswith("postgresql://") or db_url.startswith("postgres://")):
        raise RuntimeError("pg_dump restore requires a PostgreSQL database URL")
    from urllib.parse import urlparse
    parsed = urlparse(db_url)
    env = os.environ.copy()
    if parsed.password:
        env["PGPASSWORD"] = parsed.password
    clean_url = f"{parsed.scheme}://{parsed.username}@{parsed.hostname}:{parsed.port}{parsed.path}"
    result = subprocess.run([psql_path, "--no-owner", "--no-acl", "-f", sql_path, clean_url],
                            capture_output=True, text=True, env=env)
    if result.returncode != 0:
        raise RuntimeError(f"psql restore failed: {result.stderr[:400]}")


def _post_restore_health_check(engine) -> dict:
    """Post-restore health check: connection works and core tables return row counts."""
    from sqlalchemy import inspect as sql_inspect, text
    try:
        insp = sql_inspect(engine)
        tables = insp.get_table_names()
        counts = {}
        for t in ("schools", "users", "students", "invoices", "payments", "journal_entries"):
            if t in tables:
                with engine.connect() as conn:
                    counts[t] = conn.execute(text(f'SELECT COUNT(*) FROM "{t}"')).scalar()
        return {"ok": True, "tables_found": len(tables), "core_row_counts": counts}
    except Exception as exc:
        return {"ok": False, "detail": str(exc)[:300]}


def _plaintext_in_production() -> bool:
    """True when production backups would be written unencrypted."""
    from app.config import settings
    if not settings.is_production:
        return False
    return not (settings.backup_encrypt_enabled and settings.backup_encryption_key)


def backup_status() -> dict:
    """Status for the admin UI and the heartbeat: last success, count, staleness.

    healthy is False when the newest backup is older than 24 h (or none exists) —
    the admin page shows a red warning for that.
    """
    manifest = _load_manifest()
    state = _load_status()
    last_failure = state.get("last_failure")
    if not manifest:
        reason = "last_backup_failed" if last_failure else "no_backups"
        return {"healthy": False, "reason": reason, "backup_count": 0, "latest": None,
                "last_failure": last_failure}
    latest = max(manifest, key=lambda e: e["created_at"])
    latest_dt = datetime.fromisoformat(latest["created_at"])
    age_hours = (datetime.now(timezone.utc) - latest_dt).total_seconds() / 3600
    failed_after_latest = bool(last_failure) and last_failure.get("at", "") > latest["created_at"]
    if failed_after_latest:
        reason = "last_backup_failed"
    elif latest.get("cloud_uploaded") is False:
        reason = "cloud_upload_failed"
    elif age_hours > 24:
        reason = "stale_over_24h"
    elif _plaintext_in_production():
        # SECURITY (B-4): production backups must be encrypted. Not a startup refusal
        # (that would stop installs with no key); it is an unhealthy status that the
        # admin page and the fleet heartbeat both see.
        reason = "plaintext_backup_in_production"
    else:
        reason = None
    return {
        "healthy": reason is None,
        "reason": reason,
        "backup_count": len(manifest),
        "latest": latest,
        "age_hours": round(age_hours, 1),
        "last_failure": last_failure,
    }


def _apply_rotation():
    now = datetime.now(timezone.utc)
    manifest = _load_manifest()

    by_age = sorted(manifest, key=lambda e: e["created_at"], reverse=True)

    keep = set()

    kept_hourly = 0
    for e in by_age:
        created = datetime.fromisoformat(e["created_at"])
        if (now - created) < timedelta(hours=24):
            if kept_hourly < BACKUP_RETENTION_HOURLY:
                keep.add(e["filename"])
                kept_hourly += 1

    kept_daily = 0
    seen_dates = set()
    for e in by_age:
        created = datetime.fromisoformat(e["created_at"])
        date_key = created.strftime("%Y-%m-%d")
        if date_key not in seen_dates:
            if kept_daily < BACKUP_RETENTION_DAILY:
                keep.add(e["filename"])
                seen_dates.add(date_key)
                kept_daily += 1

    kept_weekly = 0
    seen_weeks = set()
    for e in by_age:
        created = datetime.fromisoformat(e["created_at"])
        week_key = created.strftime("%Y-W%W")
        if week_key not in seen_weeks:
            if kept_weekly < BACKUP_RETENTION_WEEKLY:
                keep.add(e["filename"])
                seen_weeks.add(week_key)
                kept_weekly += 1

    for e in manifest:
        if e["filename"] not in keep:
            filepath = os.path.join(BACKUP_DIR, e["filename"])
            if os.path.exists(filepath):
                os.remove(filepath)

    manifest = [e for e in manifest if e["filename"] in keep]
    _save_manifest(manifest)


def list_backups() -> list:
    return list(reversed(_load_manifest()))


def delete_backup(filename: str) -> bool:
    filepath = os.path.join(BACKUP_DIR, filename)
    if os.path.exists(filepath):
        os.remove(filepath)
    manifest = _load_manifest()
    manifest = [e for e in manifest if e["filename"] != filename]
    _save_manifest(manifest)
    return True


def _format_size(bytes_: int) -> str:
    for unit in ["B", "KB", "MB", "GB"]:
        if bytes_ < 1024:
            return f"{bytes_:.1f} {unit}"
        bytes_ /= 1024
    return f"{bytes_:.1f} TB"
