import json
import os
import shutil
import subprocess
from datetime import UTC, datetime, timedelta

from app.config import settings
from app.core.constants import BACKUP_RETENTION_DAILY, BACKUP_RETENTION_HOURLY, BACKUP_RETENTION_WEEKLY
from app.utils.circuit_breaker import CircuitBreaker

BACKUP_DIR = (
    os.path.abspath(settings.backup_dir)
    if settings.backup_dir
    else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "backups")
)
_cloud_backup_breaker = CircuitBreaker("cloud_backup", failure_threshold=3, recovery_timeout=120)
MANIFEST_PATH = os.path.join(BACKUP_DIR, "manifest.json")
os.makedirs(BACKUP_DIR, exist_ok=True)

# Dump/restore of a production database can legitimately take minutes.
RESTORE_TIMEOUT_SECONDS = 900


def _psql_target() -> tuple[str, dict]:
    """Connection URL (password stripped) + env carrying PGPASSWORD for psql/pg_dump.

    Both the dump and the restore sides must connect the same way; keeping it in
    one helper prevents the two from drifting (e.g. one reading the password and
    the other silently hanging on a password prompt).
    """
    db_url = settings.database_url
    env = os.environ.copy()
    if db_url.startswith("postgresql://") or db_url.startswith("postgres://"):
        from urllib.parse import urlparse
        parsed = urlparse(db_url)
        if parsed.password:
            env["PGPASSWORD"] = parsed.password
        query = f"?{parsed.query}" if parsed.query else ""
        clean_url = f"{parsed.scheme}://{parsed.username}@{parsed.hostname}:{parsed.port}{parsed.path}{query}"
        return clean_url, env
    return db_url, env


def _load_manifest() -> list:
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH) as f:
            return json.load(f)
    return []


def _save_manifest(entries: list):
    with open(MANIFEST_PATH, "w") as f:
        json.dump(entries, f, indent=2, default=str)


def _encrypt_file(filepath: str, recipient_key: str | None = None) -> str:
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

    import urllib.parse
    import urllib.request

    try:
        url = f"{settings.backup_cloud_url.rstrip('/')}/{os.path.basename(filepath)}"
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


def create_backup(encrypt: bool | None = None) -> dict:
    now = datetime.now(UTC)
    filename = f"zenova_backup_{now.strftime('%Y%m%d_%H%M%S')}.sql"
    filepath = os.path.join(BACKUP_DIR, filename)
    pg_dump_path = shutil.which("pg_dump")

    if pg_dump_path:
        target, env = _psql_target()
        cmd = [pg_dump_path, "--no-owner", "--no-acl", "-f", filepath, target]
        result = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=RESTORE_TIMEOUT_SECONDS)
        if result.returncode != 0:
            raise RuntimeError(f"pg_dump failed: {result.stderr}")
        size = os.path.getsize(filepath)
    else:
        filepath_safe = filepath + ".json"
        manifest = _load_manifest()
        with open(filepath_safe, "w") as f:
            json.dump({"backup": "placeholder", "manifest": manifest}, f)
        size = os.path.getsize(filepath_safe)
        filepath = filepath_safe

    # Encrypt if requested
    encrypt = encrypt if encrypt is not None else settings.backup_encrypt_enabled
    if encrypt and settings.backup_encryption_key:
        original_path = filepath
        filepath = _encrypt_file(filepath, settings.backup_encryption_key)
        if filepath != original_path:
            size = os.path.getsize(filepath)

    entry = {
        "filename": os.path.basename(filepath),
        "created_at": now.isoformat(),
        "size_bytes": size,
        "size_display": _format_size(size),
        "encrypted": encrypt and settings.backup_encryption_key and filepath.endswith((".age", ".gpg")),
    }

    manifest = _load_manifest()
    manifest.append(entry)
    _save_manifest(manifest)

    entry.pop("size_bytes", None)

    # Upload to cloud after successful backup
    if settings.backup_cloud_url:
        _upload_to_cloud(filepath)

    _apply_rotation()

    return entry


def _apply_rotation():
    now = datetime.now(UTC)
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


def _decrypt_backup(filepath: str) -> tuple[str, str]:
    """Decrypt an encrypted backup to a temp file next to it.

    Returns (decrypted_path, decrypted_path) — the second value is the temp file
    the caller must remove afterwards, even on failure.
    """
    identity = settings.backup_decrypt_identity_file
    if not identity or not os.path.exists(identity):
        raise RuntimeError(
            "Backup is encrypted; set BACKUP_DECRYPT_IDENTITY_FILE to the age/GPG "
            "private key file to restore encrypted backups"
        )
    out_path = filepath + ".restored.sql"
    if filepath.endswith(".age"):
        tool = shutil.which("age")
        if not tool:
            raise RuntimeError("age is not installed — cannot decrypt the backup")
        cmd = [tool, "-d", "-i", identity, "-o", out_path, filepath]
    else:
        tool = shutil.which("gpg")
        if not tool:
            raise RuntimeError("gpg is not installed — cannot decrypt the backup")
        cmd = [tool, "--yes", "--batch", "-o", out_path, "--decrypt", filepath]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=RESTORE_TIMEOUT_SECONDS)
    if result.returncode != 0:
        raise RuntimeError(f"Backup decryption failed: {result.stderr}")
    return out_path, out_path


def restore_backup(filename: str) -> dict:
    """Restore a backup file into the configured database.

    Plain-SQL pg_dump output contains no DROP/CREATE statements, so applying it
    over a live schema duplicates or conflicts on every table — the public
    schema is wiped first and the dump applied with ON_ERROR_STOP. This is
    deliberately destructive: the HTTP endpoint (POST /backups/{filename}/restore)
    requires an explicit confirm flag and LICENSE_MANAGE permission, and every
    call is audit-logged. For planned migrations between servers prefer
    deploy/migrate.sh, which runs with the app stopped.
    """
    filename = os.path.basename(filename)
    filepath = os.path.join(BACKUP_DIR, filename)
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Backup file not found: {filename}")

    psql_path = shutil.which("psql")
    if not psql_path:
        raise RuntimeError("psql not found — restore requires the PostgreSQL client tools")

    dump_path = filepath
    temp_decrypted = None
    if filename.endswith((".age", ".gpg")):
        dump_path, temp_decrypted = _decrypt_backup(filepath)

    try:
        target, env = _psql_target()

        wipe = subprocess.run(
            [psql_path, target, "--set", "ON_ERROR_STOP=1",
             "-c", "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;"],
            capture_output=True, text=True, env=env, timeout=RESTORE_TIMEOUT_SECONDS,
        )
        if wipe.returncode != 0:
            raise RuntimeError(f"Restore failed while clearing the schema: {wipe.stderr}")

        apply = subprocess.run(
            [psql_path, target, "--set", "ON_ERROR_STOP=1", "-f", dump_path],
            capture_output=True, text=True, env=env, timeout=RESTORE_TIMEOUT_SECONDS,
        )
        if apply.returncode != 0:
            raise RuntimeError(f"Restore failed while applying the dump: {apply.stderr}")
    finally:
        if temp_decrypted and os.path.exists(temp_decrypted):
            os.remove(temp_decrypted)

    return {
        "restored_from": filename,
        "restored_at": datetime.now(UTC).isoformat(),
        "encrypted_source": dump_path != filepath,
    }
