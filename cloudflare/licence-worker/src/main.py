"""ZENOVA licence authority on Cloudflare Workers (Python / FastAPI).

Serves the same `POST /api/v1/license/school-verify` contract as the
license-server on U, from a D1 table, so a school outside the LAN can verify a
licence over a public HTTPS host (`*.workers.dev`) without owning a domain.

Signing is the school's existing scheme: HMAC-SHA256 over
`timestamp|server_id|canonical_json(body)` with the shared HEARTBEAT_SECRET.
"""
from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from workers import asgi

app = FastAPI()

HMAC_MAX_CLOCK_SKEW_SECONDS = 300 + 600


def _env(request: Request):
    return request.scope.get("env")


def _hmac_ok(request: Request, body: dict, secret: str) -> bool:
    signature = request.headers.get("x-hmac-signature", "")
    server_id = request.headers.get("x-server-id", "")
    timestamp = request.headers.get("x-timestamp", "")
    if not (signature and timestamp):
        return False
    try:
        ts = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
    except ValueError:
        return False
    now = datetime.now(timezone.utc)
    if abs((now - ts).total_seconds()) > HMAC_MAX_CLOCK_SKEW_SECONDS:
        return False
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    message = f"{timestamp}|{server_id}|{canonical}".encode()
    expected = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@app.get("/api/v1/license/ping")
async def ping():
    return {"status": "ok", "runtime": "cloudflare-workers"}


@app.post("/api/v1/license/school-verify")
async def school_verify(request: Request):
    env = _env(request)
    secret = getattr(env, "HEARTBEAT_SECRET", None) or ""
    body = await request.json()

    # A school token path exists on the origin (login-issued JWT); on the
    # public Worker only signed machine calls are accepted.
    if not secret or not _hmac_ok(request, body, secret):
        return JSONResponse(status_code=401, content={"detail": "X-HMAC-Signature required"})

    key = (body.get("key") or "").strip()
    school_code = (body.get("school_code") or "").strip()
    machine_fingerprint = (body.get("machine_fingerprint") or "").strip()

    row = await env.DB.prepare(
        "SELECT key, license_type, status, valid_until, max_users, plan, features, "
        "school_code, school_name, machine_fingerprint FROM licences WHERE key = ?"
    ).bind(key).first()

    if not row:
        return {"valid": False, "message": "License key not found"}

    bound_code = (row.get("school_code") or "").strip()
    if bound_code and school_code and bound_code.lower() != school_code.lower():
        return {"valid": False, "message": "License does not belong to this school"}

    status = (row.get("status") or "").lower()
    if status == "suspended":
        return {"valid": False, "message": "License has been suspended"}
    if status == "revoked":
        return {"valid": False, "message": "License has been revoked"}
    if status == "expired":
        return {"valid": False, "message": "License has expired"}

    valid_until = row.get("valid_until")
    if valid_until:
        try:
            until = datetime.fromisoformat(str(valid_until).replace("Z", "+00:00"))
            if until.tzinfo is None:
                until = until.replace(tzinfo=timezone.utc)
            if until < datetime.now(timezone.utc):
                return {"valid": False, "message": "License has expired"}
        except ValueError:
            pass

    pinned = (row.get("machine_fingerprint") or "").strip()
    if pinned and machine_fingerprint and pinned != machine_fingerprint:
        return {"valid": False, "message": "Hardware fingerprint mismatch"}

    features = {}
    if row.get("features"):
        try:
            features = json.loads(row["features"]) or {}
        except (ValueError, TypeError):
            features = {}

    return {
        "valid": True,
        "license_type": row.get("license_type") or "",
        "status": status or "active",
        "valid_until": valid_until,
        "max_users": row.get("max_users"),
        "plan": row.get("plan") or "",
        "features": features,
        "school_code": row.get("school_code") or "",
        "school_name": row.get("school_name") or "",
        "message": "License is valid",
    }


def _heartbeat_signature_ok(request: Request, raw: bytes, body: dict, secret: str) -> bool:
    """The school's v3 heartbeat signature: HMAC over
    `school_code.server_id.license_key.timestamp.nonce.sha256(body)`."""
    signature = request.headers.get("x-hmac-signature", "")
    timestamp = request.headers.get("x-heartbeat-timestamp", "")
    nonce = request.headers.get("x-heartbeat-nonce", "")
    if not (signature and timestamp and nonce):
        return False
    try:
        sent = datetime.fromtimestamp(int(timestamp), tz=timezone.utc)
    except (ValueError, OverflowError, OSError):
        return False
    if abs((datetime.now(timezone.utc) - sent).total_seconds()) > HMAC_MAX_CLOCK_SKEW_SECONDS:
        return False
    message = (
        f"{body.get('school_code') or ''}.{body.get('server_id') or ''}."
        f"{body.get('license_key') or ''}.{timestamp}.{nonce}."
        f"{hashlib.sha256(raw).hexdigest()}"
    )
    expected = hmac.new(secret.encode(), message.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@app.post("/api/v1/heartbeat")
async def heartbeat(request: Request):
    """Accept a school heartbeat from anywhere and answer with control directives.

    Mirrors the org/license-server route: the directive is derived from the
    licence row in D1, never from the request, so a replayed or forged body
    cannot change authorization.
    """
    env = _env(request)
    secret = getattr(env, "HEARTBEAT_SECRET", None) or ""
    raw = await request.body()
    try:
        body = json.loads(raw or b"{}")
    except ValueError:
        return JSONResponse(status_code=400, content={"detail": "Invalid JSON"})
    if not isinstance(body, dict):
        return JSONResponse(status_code=400, content={"detail": "Invalid JSON"})

    now = datetime.now(timezone.utc)
    if not secret or not _heartbeat_signature_ok(request, raw, body, secret):
        return JSONResponse(
            status_code=200,
            content={
                "status": "rejected",
                "received_at": now.isoformat(),
                "message": "Heartbeat signature or replay check failed",
            },
        )

    server_id = (body.get("server_id") or "").strip()
    school_code = (body.get("school_code") or "").strip()
    license_key = (body.get("license_key") or "").strip()

    await env.DB.prepare(
        "INSERT INTO school_heartbeats (server_id, school_code, server_role, version, "
        "license_key, cpu_percent, backup_healthy, reported_at, received_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) "
        "ON CONFLICT(server_id) DO UPDATE SET school_code=excluded.school_code, "
        "server_role=excluded.server_role, version=excluded.version, "
        "license_key=excluded.license_key, cpu_percent=excluded.cpu_percent, "
        "backup_healthy=excluded.backup_healthy, reported_at=excluded.reported_at, "
        "received_at=excluded.received_at"
    ).bind(
        server_id,
        school_code,
        body.get("server_role") or "",
        body.get("version") or "",
        license_key,
        1 if body.get("backup_healthy") is True else 0 if body.get("backup_healthy") is False else None,
        body.get("cpu_percent"),
        body.get("timestamp") or "",
        now.isoformat(),
    ).run()

    control = {"suspend": False, "force_verify": False, "message": ""}
    row = None
    if license_key:
        row = await env.DB.prepare(
            "SELECT status FROM licences WHERE key = ?"
        ).bind(license_key).first()
    if row is not None:
        status = (row.get("status") or "").lower()
        if status == "suspended":
            control = {"suspend": True, "force_verify": False,
                       "message": "License suspended by ZENOVA"}
        elif status == "revoked":
            control = {"suspend": True, "force_verify": True,
                       "message": "License revoked by ZENOVA"}
        elif status == "expired":
            control = {"suspend": True, "force_verify": True,
                       "message": "License expired — contact ZENOVA"}

    return {"status": "ok", "received_at": now.isoformat(), "control": control}


@app.post("/api/v1/licence-sync")
async def licence_sync(request: Request):
    """Upsert licence rows pushed by the licence server on U (admin secret)."""
    env = _env(request)
    secret = getattr(env, "SYNC_SECRET", None) or ""
    if not secret or request.headers.get("x-sync-secret", "") != secret:
        return JSONResponse(status_code=401, content={"detail": "X-Sync-Secret required"})

    payload = await request.json()
    rows = payload.get("licences") if isinstance(payload, dict) else payload
    if not isinstance(rows, list):
        return JSONResponse(status_code=422, content={"detail": "Expected a list of licences"})

    count = 0
    for row in rows:
        key = (row or {}).get("key")
        if not key:
            continue
        await env.DB.prepare(
            "INSERT INTO licences (key, license_type, status, valid_until, max_users, plan, "
            "features, school_code, school_name, machine_fingerprint, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(key) DO UPDATE SET license_type=excluded.license_type, "
            "status=excluded.status, valid_until=excluded.valid_until, "
            "max_users=excluded.max_users, plan=excluded.plan, features=excluded.features, "
            "school_code=excluded.school_code, school_name=excluded.school_name, "
            "machine_fingerprint=excluded.machine_fingerprint, updated_at=excluded.updated_at"
        ).bind(
            key,
            row.get("license_type") or "",
            row.get("status") or "active",
            row.get("valid_until"),
            row.get("max_users"),
            row.get("plan") or "",
            row.get("features") if isinstance(row.get("features"), str) else json.dumps(row.get("features") or {}),
            row.get("school_code") or "",
            row.get("school_name") or "",
            row.get("machine_fingerprint") or "",
            datetime.now(timezone.utc).isoformat(),
        ).run()
        count += 1
    return {"synced": count}


Default = asgi.entrypoint(app)
