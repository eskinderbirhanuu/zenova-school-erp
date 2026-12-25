import json
import logging
import os
import shutil
import subprocess
from datetime import UTC, datetime, timedelta

from app.config import settings
from app.core.constants import BACKUP_RETENTION_DAILY, BACKUP_RETENTION_HOURLY, BACKUP_RETENTION_WEEKLY
from app.utils.circuit_breaker import CircuitBreaker

logger = logging.getLogger(__name__)

BACKUP_DIR = (
    os.path.abspath(settings.backup_dir)
    if settings.backup_dir
    else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "backups")
)
_cloud_backup_breaker = CircuitBreaker("cloud_backup", failure_threshold=3, recovery_timeout=120)
MANIFEST_PATH = os.path.join(BACKUP_DIR, "manifest.json")
# Last attempt result, so the screen can say "no successful backup for N hours"
# instead of showing a list that looks fine.
STATUS_PATH = os.path.join(BACKUP_DIR, "backup-status.json")
# The age keypair. It is kept outside the backup directory on purpose: a key
# stored next to the archive is no protection at all. Losing it makes every
# encrypted backup unreadable, so the docs tell the operator to copy it off the
# server.
KEY_DIR = (
    os.path.abspath(settings.backup_key_dir)
    if settings.backup_key_dir
    else os.path.join(os.path.dirname(BACKUP_DIR), "backup-keys")
)
IDENTITY_PATH = os.path.join(KEY_DIR, "backup-identity.key")
RECIPIENT_PATH = os.path.join(KEY_DIR, "backup-recipient.pub")
os.makedirs(BACKUP_DIR, exist_ok=True)


def _record_status(success: bool, filename: str | None = None, error: str | None = None):
    now = datetime.now(UTC).isoformat()
    state = {}
    if os.path.exists(STATUS_PATH):
        try:
            with open(STATUS_PATH) as f:
                state = json.load(f)
        except (OSError, ValueError):
            state = {}
    state["last_attempt_at"] = now
    if success:
        state["last_success_at"] = now
        state["last_filename"] = filename
        state["last_error"] = None
    else:
        state["last_error"] = (error or "unknown error")[:500]
        state["last_error_at"] = now
    try:
        with open(STATUS_PATH, "w") as f:
            json.dump(state, f, indent=2)
    except OSError:
        logger.warning("Could not write backup status file %s", STATUS_PATH, exc_info=True)


def backup_status() -> dict:
    """Is the school actually protected right now?

    A list of files is not an answer: the nightly job can fail every night and
    the screen still shows last month's files. This reports the last attempt,
    the last success, and the two settings that decide whether a backup protects
    anything (encryption key present, off-server copy configured).
    """
    state = {}
    if os.path.exists(STATUS_PATH):
        try:
            with open(STATUS_PATH) as f:
                state = json.load(f)
        except (OSError, ValueError):
            state = {}

    backups = list_backups()
    last_success = state.get("last_success_at")
    if not last_success and backups:
        # A worker dump has no status entry; its own timestamp is the evidence.
        last_success = backups[0].get("created_at")

    stale_hours = getattr(settings, "backup_stale_hours", 36)
    healthy = False
    age_hours = None
    if last_success:
        try:
            moment = datetime.fromisoformat(str(last_success))
            if moment.tzinfo is None:
                moment = moment.replace(tzinfo=UTC)
            age_hours = round((datetime.now(UTC) - moment).total_seconds() / 3600, 1)
            healthy = age_hours <= stale_hours
        except ValueError:
            healthy = bool(backups)

    recipient, identity = _encryption_material(create=False)
    warnings = []
    if not backups:
        warnings.append("No backup file exists yet")
    elif not healthy:
        warnings.append(f"Last successful backup was {age_hours} hours ago")
    if state.get("last_error"):
        warnings.append(f"Last backup error: {state['last_error']}")
    if settings.backup_encrypt_enabled and not recipient:
        warnings.append("Encryption is enabled but no key exists yet — the next backup creates one")
    if not settings.backup_cloud_url:
        warnings.append("No off-server copy is configured (BACKUP_CLOUD_URL is empty)")

    return {
        "healthy": healthy and bool(backups),
        "stale_after_hours": stale_hours,
        "last_success_at": last_success,
        "age_hours": age_hours,
        "last_attempt_at": state.get("last_attempt_at"),
        "last_error": state.get("last_error"),
        "backup_count": len(backups),
        "encryption": {
            "enabled": bool(settings.backup_encrypt_enabled),
            "key_present": bool(recipient),
            "identity_present": bool(identity and os.path.exists(identity)),
            "identity_path": identity,
        },
        "off_site_configured": bool(settings.backup_cloud_url),
        "warnings": warnings,
    }


def _encryption_material(create: bool = True) -> tuple[str, str | None]:
    """Return (recipient_public_key, identity_file_path).

    `create=True` generates an age keypair on first use, so a school gets
    encrypted backups with no setup step. The identity file stays on the server
    (restore needs it) and must also be copied off the server by the operator.
    """
    recipient = settings.backup_encryption_key or ""
    identity = settings.backup_decrypt_identity_file or ""

    if (not recipient or not identity) and os.path.exists(IDENTITY_PATH):
        if not identity:
            identity = IDENTITY_PATH
        if not recipient and os.path.exists(RECIPIENT_PATH):
            try:
                with open(RECIPIENT_PATH) as f:
                    recipient = f.read().strip()
            except OSError:
                recipient = ""

    if recipient and identity:
        return recipient, identity
    if not create:
        return recipient, identity or None

    keygen = shutil.which("age-keygen")
    if not keygen:
        raise RuntimeError(
            "Backup encryption is on, but `age-keygen` is not installed and no "
            "BACKUP_ENCRYPTION_KEY is set. Install the `age` package in the backend "
            "image, or set BACKUP_ENCRYPT_ENABLED=false deliberately."
        )

    os.makedirs(KEY_DIR, mode=0o700, exist_ok=True)
    result = subprocess.run([keygen, "-o", IDENTITY_PATH], capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"Could not create the backup encryption key: {result.stderr}")
    try:
        os.chmod(IDENTITY_PATH, 0o600)
    except OSError:
        pass
    pub = subprocess.run([keygen, "-y", IDENTITY_PATH], capture_output=True, text=True)
    if pub.returncode != 0:
        raise RuntimeError(f"Could not read the new backup key: {pub.stderr}")
    recipient = pub.stdout.strip()
    with open(RECIPIENT_PATH, "w") as f:
        f.write(recipient + "\n")

    settings.backup_encryption_key = recipient
    if not settings.backup_decrypt_identity_file:
        settings.backup_decrypt_identity_file = IDENTITY_PATH
    logger.warning(
        "Created a backup encryption key at %s. Copy this file off the server: "
        "without it, encrypted backups cannot be restored.",
        IDENTITY_PATH,
    )
    return recipient, IDENTITY_PATH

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
        from urllib.parse import unquote, urlparse
        parsed = urlparse(db_url)
        if parsed.password:
            # The URL carries the password percent-encoded (`@` becomes `%40`);
            # psql expects the raw value. Without the decode, every backup on a
            # deployment whose password contains a reserved character failed
            # with "password authentication failed".
            env["PGPASSWORD"] = unquote(parsed.password)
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
    """Encrypt a file with age (preferred) or GPG, and delete the plain text.

    Raises when encryption was asked for but could not be done. Returning the
    plain file here used to look like success: the screen said encryption was
    on while every backup sat unencrypted on the school's disk.
    """
    if not recipient_key:
        raise RuntimeError("Backup encryption is enabled but no recipient key is configured")

    encrypted_path = filepath + ".age"

    age_path = shutil.which("age")
    if age_path:
        result = subprocess.run(
            [age_path, "-r", recipient_key, "-o", encrypted_path, filepath],
            capture_output=True, text=True,
        )
        if result.returncode == 0 and os.path.getsize(encrypted_path) > 0:
            os.remove(filepath)
            return encrypted_path
        if os.path.exists(encrypted_path):
            os.remove(encrypted_path)
        age_error = result.stderr.strip()
    else:
        age_error = "age is not installed"

    gpg_path = shutil.which("gpg")
    if gpg_path:
        gpg_out = filepath + ".gpg"
        result = subprocess.run(
            [gpg_path, "--yes", "--batch", "--trust-model", "always",
             "-r", recipient_key, "--encrypt", "--output", gpg_out, filepath],
            capture_output=True, text=True,
        )
        if result.returncode == 0 and os.path.getsize(gpg_out) > 0:
            os.remove(filepath)
            return gpg_out
        if os.path.exists(gpg_out):
            os.remove(gpg_out)
        raise RuntimeError(f"Backup encryption failed: {result.stderr.strip()}")

    raise RuntimeError(
        "Backup encryption is enabled but neither `age` nor `gpg` is installed in "
        f"the backend image ({age_error})"
    )


def _upload_to_cloud(filepath: str) -> bool:
    """Upload backup to cloud storage. Supports S3-compatible and rclone."""
    if not settings.backup_cloud_url:
        return False

    import urllib.parse
    import urllib.request

    try:
        url = f"{settings.backup_cloud_url.rstrip('/')}/{os.path.basename(filepath)}"
        # A backup carries the whole school database. Basic-auth credentials sent
        # over plain HTTP travel in clear text on the school LAN; refuse it unless
        # an operator explicitly accepted the risk for a trusted link.
        scheme = urllib.parse.urlparse(url).scheme.lower()
        if scheme != "https":
            if not settings.backup_cloud_allow_insecure:
                logger.error(
                    "Cloud backup refused: BACKUP_CLOUD_URL must use https, got %r. "
                    "Set BACKUP_CLOUD_ALLOW_INSECURE=true only for a trusted local link.",
                    scheme,
                )
                return False
            logger.warning("Cloud backup uses %r — credentials are not protected in transit", scheme)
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

    try:
        if pg_dump_path:
            target, env = _psql_target()
            cmd = [pg_dump_path, "--no-owner", "--no-acl", "-f", filepath, target]
            result = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=RESTORE_TIMEOUT_SECONDS)
            if result.returncode != 0:
                raise RuntimeError(f"pg_dump failed: {result.stderr}")
            size = os.path.getsize(filepath)
            if size == 0:
                raise RuntimeError("pg_dump produced an empty file — the backup holds no data")
        else:
            # `pg_dump` is the backup. Writing a small JSON file in its place created
            # a manifest entry that looked like a real backup while holding none of
            # the school's data — an operator would discover the loss only when a
            # restore was needed. Fail loudly instead.
            raise RuntimeError(
                "pg_dump not found — the PostgreSQL client tools are required to back up "
                "the database. Install postgresql-client in the backend image."
            )

        # Encryption is on by default. The first backup creates the key.
        encrypt = settings.backup_encrypt_enabled if encrypt is None else encrypt
        if encrypt:
            recipient, _ = _encryption_material()
            filepath = _encrypt_file(filepath, recipient)
            size = os.path.getsize(filepath)
    except Exception as e:
        _record_status(False, error=str(e))
        raise

    entry = {
        "filename": os.path.basename(filepath),
        "created_at": now.isoformat(),
        "size_bytes": size,
        "size_display": _format_size(size),
        "encrypted": filepath.endswith((".age", ".gpg")),
    }

    manifest = _load_manifest()
    manifest.append(entry)
    _save_manifest(manifest)

    entry.pop("size_bytes", None)

    # Upload to cloud after successful backup
    if settings.backup_cloud_url:
        if not _upload_to_cloud(filepath):
            logger.warning("Backup %s was not copied off the server", entry["filename"])

    _record_status(True, filename=entry["filename"])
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
    """Every backup file on disk, newest first.

    The manifest alone is not the truth: the deployment's `backup-worker` writes
    `pg_dump` files straight into this directory without touching the manifest,
    so a manifest-only listing showed an empty screen while real backups sat next
    to it. Files are the source; the manifest only supplies the recorded time.
    """
    known = {entry["filename"]: entry for entry in _load_manifest()}
    entries = []
    try:
        names = os.listdir(BACKUP_DIR)
    except OSError:
        return []
    for name in names:
        if not name.startswith("zenova_") or not name.endswith((".sql", ".age", ".gpg")):
            continue
        path = os.path.join(BACKUP_DIR, name)
        if not os.path.isfile(path):
            continue
        entry = dict(known.get(name) or {})
        size = os.path.getsize(path)
        entry.update({
            "filename": name,
            "size_bytes": size,
            "size_display": _format_size(size),
            "encrypted": name.endswith((".age", ".gpg")),
        })
        entry.setdefault(
            "created_at",
            datetime.fromtimestamp(os.path.getmtime(path), UTC).isoformat(),
        )
        entries.append(entry)
    entries.sort(key=lambda e: str(e["created_at"]), reverse=True)
    return entries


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
    identity = settings.backup_decrypt_identity_file or ""
    if not identity and os.path.exists(IDENTITY_PATH):
        # The key this server generated for itself; the normal case on a school
        # server, where nobody set BACKUP_DECRYPT_IDENTITY_FILE by hand.
        identity = IDENTITY_PATH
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

    # One transaction for the wipe AND the load. Without it a dump that fails
    # half way (a client/server version mismatch, a truncated file) left the
    # school with an empty schema: the wipe had committed and the load had not.
    combined = os.path.join(BACKUP_DIR, f".restore-{os.getpid()}.sql")
    try:
        target, env = _psql_target()

        with open(combined, "wb") as out, open(dump_path, "rb") as src:
            out.write(b"DROP SCHEMA IF EXISTS public CASCADE;\nCREATE SCHEMA public;\n")
            shutil.copyfileobj(src, out)

        apply = subprocess.run(
            [psql_path, target, "--single-transaction", "--set", "ON_ERROR_STOP=1",
             "-f", combined],
            capture_output=True, text=True, env=env, timeout=RESTORE_TIMEOUT_SECONDS,
        )
        if apply.returncode != 0:
            raise RuntimeError(
                "Restore failed while applying the dump; the database was rolled back "
                f"to its previous contents: {apply.stderr}"
            )
    finally:
        if temp_decrypted and os.path.exists(temp_decrypted):
            os.remove(temp_decrypted)
        if os.path.exists(combined):
            os.remove(combined)

    return {
        "restored_from": filename,
        "restored_at": datetime.now(UTC).isoformat(),
        "encrypted_source": dump_path != filepath,
    }
