"""FCM push verification harness (Gap N2 — push channel).

Two modes, both pointing the relay at FAKE local OAuth + FCM servers so the
full relay path (JWT-bearer OAuth -> FCM HTTP v1) is exercised without
touching Google:

  relay   (in-process, no server, no real DB)
      Drives app.services.fcm_relay.send_push directly with a stub DB session
      and patched settings. Verifies OAuth JWT-bearer flow (RS256 signature,
      iss/aud/scope), the FCM HTTP v1 request (project, bearer token, body),
      UNREGISTERED pruning, and that FCM 500 is non-fatal.

  server  (real dev backend over HTTP — the full path a real deploy takes)
      Spawns uvicorn with FEATURE_PUSH + fake-FCM env vars against the local
      dev DB, seeds a throwaway user, then over HTTP: login (new device) ->
      register device token -> login with a SECOND new device -> the
      new-device alert notification flows through send_notification ->
      send_push -> fake OAuth -> fake FCM. Also verifies UNREGISTERED
      pruning through the real API + DB, and the in-app inbox.

Usage (from repo root, with a python that has the backend deps):
  .venv312/Scripts/python.exe backend/scripts/fcm_push_harness.py              # relay
  .venv312/Scripts/python.exe backend/scripts/fcm_push_harness.py --mode server

Server mode spins its own throwaway postgres:16 + redis:7 containers on free
ports and runs alembic migrations (fully self-contained; images must already be
pulled locally). Pass --database-url/--redis-url to target an existing stack
instead (e.g. the dev DB on a machine without port squatters):
  python backend/scripts/fcm_push_harness.py --mode server \
      --database-url postgresql://zenova_user:zenova_pass@127.0.0.1:5432/zenova_db
Optional env: FCM_HARNESS_PASSWORD (default HarnessPass123!).

Exit code: 0 = all checks passed, 1 = failures. Prints a JSON summary.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs
from unittest.mock import MagicMock, patch

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]

RESULTS: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    RESULTS.append({"check": name, "ok": bool(ok), "detail": detail})
    print(f"  {'PASS' if ok else 'FAIL'}  {name}" + (f"  [{detail}]" if detail and not ok else ""))
    return bool(ok)


def pick_free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


class FakeOAuth:
    """Stands in for https://oauth2.googleapis.com/token."""

    def __init__(self) -> None:
        self.requests: list[dict] = []
        self.counter = 0
        self.lock = threading.Lock()
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):  # noqa: N802
                length = int(self.headers.get("Content-Length", 0))
                form = self.rfile.read(length).decode()
                fields = {k: v[0] for k, v in parse_qs(form).items()}
                with outer.lock:
                    outer.counter += 1
                    n = outer.counter
                    outer.requests.append({"grant_type": fields.get("grant_type"), "assertion": fields.get("assertion")})
                body = json.dumps({"access_token": f"fake-oauth-token-{n}", "expires_in": 3600, "token_type": "Bearer"}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):  # silence
                pass

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def start(self) -> None:
        self.thread.start()

    def stop(self) -> None:
        self.httpd.shutdown()


class FakeFCM:
    """Stands in for https://fcm.googleapis.com/v1/projects/<proj>/messages:send."""

    def __init__(self) -> None:
        self.messages: list[dict] = []
        self.state = {"mode": "ok"}  # "ok" | "unregistered"
        self.lock = threading.Lock()
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):  # noqa: N802
                length = int(self.headers.get("Content-Length", 0))
                raw = self.rfile.read(length).decode()
                m = re.search(r"/v1/projects/([^/]+)/messages:send", self.path)
                with outer.lock:
                    outer.messages.append({
                        "auth": self.headers.get("Authorization", ""),
                        "project": m.group(1) if m else None,
                        "body": json.loads(raw) if raw else {},
                    })
                if outer.state["mode"] == "unregistered":
                    self.send_response(404)
                    body = b'{"error": {"status": "NOT_FOUND", "message": "Requested entity was not found."}}'
                else:
                    self.send_response(200)
                    body = b'{"name": "projects/fcm-harness/messages/1"}'
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *a):  # silence
                pass

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def start(self) -> None:
        self.thread.start()

    def stop(self) -> None:
        self.httpd.shutdown()

    def wait_for_token(self, token: str, timeout: float = 15.0) -> dict | None:
        deadline = time.time() + timeout
        while time.time() < deadline:
            with self.lock:
                for msg in self.messages:
                    if msg["body"].get("message", {}).get("token") == token:
                        return msg
            time.sleep(0.2)
        return None


def make_credentials() -> tuple[str, str]:
    """Returns (creds_json_str, public_key_pem)."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode()
    public_pem = key.public_key().public_bytes(
        serialization.Encoding.PEM,
        serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()
    creds = {
        "type": "service_account",
        "project_id": "fcm-harness",
        "client_email": "harness@fcm-harness.iam.gserviceaccount.com",
        "private_key": private_pem,
    }
    return json.dumps(creds), public_pem


def verify_assertion(assertion: str, public_pem: str, token_url: str) -> tuple[bool, str]:
    """Verify the OAuth JWT assertion: RS256 signature + iss/aud/scope claims."""
    from jose import jwt

    try:
        claims = jwt.decode(
            assertion, public_pem, algorithms=["RS256"], audience=token_url,
            options={"verify_exp": False},
        )
    except Exception as exc:
        return False, f"signature/claims invalid: {exc}"
    ok = (
        claims.get("iss") == "harness@fcm-harness.iam.gserviceaccount.com"
        and claims.get("scope") == "https://www.googleapis.com/auth/firebase.messaging"
        and isinstance(claims.get("iat"), int)
        and isinstance(claims.get("exp"), int)
    )
    return ok, f"claims={claims}"


# ─── Mode: relay (in-process) ────────────────────────────────────────────────
def run_relay_mode() -> bool:
    from app.config import settings
    from app.models.communication import Notification
    from app.services import fcm_relay
    from app.services.fcm_relay import send_push

    ok = True
    oauth, fcm = FakeOAuth(), FakeFCM()
    oauth.start()
    fcm.start()
    token_url = f"http://127.0.0.1:{oauth.port}/token"

    creds_json, public_pem = make_credentials()
    saved = {k: getattr(settings, k) for k in
             ("feature_push", "fcm_project_id", "fcm_credentials_json", "fcm_api_base_url", "fcm_oauth_token_url")}
    try:
        settings.feature_push = True
        settings.fcm_project_id = "fcm-harness"
        settings.fcm_credentials_json = creds_json
        settings.fcm_api_base_url = f"http://127.0.0.1:{fcm.port}"
        settings.fcm_oauth_token_url = token_url
        fcm_relay._token_cache["token"] = None
        fcm_relay._token_cache["expires_at"] = 0

        print("== relay mode: send_push -> fake OAuth -> fake FCM ==")

        def make_db(tokens: list[str]):
            db = MagicMock()
            devices = []
            for t in tokens:
                d = MagicMock()
                d.token = t
                d.is_active = True
                devices.append(d)
            # send_push chains: query(PushDevice).filter(user...).filter(school...).all()
            q = db.query.return_value
            q.filter.return_value.filter.return_value.all.return_value = devices
            return db, devices

        n = Notification(user_id="user-1", title="Fee due", message="Pay by Friday",
                         notification_type="finance", school_id="school-1")

        # 1. happy path: two active devices -> two FCM sends
        db, _ = make_db(["tok-1", "tok-2"])
        send_push(db, n)
        ok &= check("relay: FCM received 2 sends", len(fcm.messages) == 2, f"got {len(fcm.messages)}")
        got_tokens = {m["body"].get("message", {}).get("token") for m in fcm.messages}
        ok &= check("relay: both device tokens pushed", got_tokens == {"tok-1", "tok-2"}, f"got {got_tokens}")
        msg = fcm.messages[0] if fcm.messages else {}
        body = msg.get("body", {}).get("message", {})
        ok &= check("relay: FCM project in URL", msg.get("project") == "fcm-harness", f"got {msg.get('project')}")
        ok &= check("relay: bearer is the fake OAuth token", msg.get("auth") == "Bearer fake-oauth-token-1", f"got {msg.get('auth')}")
        ok &= check("relay: notification body", body.get("notification") == {"title": "Fee due", "body": "Pay by Friday"}, f"got {body.get('notification')}")
        ok &= check("relay: data.type", body.get("data", {}).get("type") == "finance", f"got {body.get('data')}")
        ok &= check("relay: commit after send", db.commit.called)

        # 2. OAuth assertion is a valid RS256 JWT from the service account
        ok &= check("relay: OAuth grant_type jwt-bearer",
                    bool(oauth.requests) and oauth.requests[0]["grant_type"] == "urn:ietf:params:oauth:grant-type:jwt-bearer",
                    f"got {oauth.requests[0]['grant_type'] if oauth.requests else 'no request'}")
        if oauth.requests:
            sig_ok, sig_detail = verify_assertion(oauth.requests[0]["assertion"], public_pem, token_url)
            ok &= check("relay: OAuth assertion signature + claims", sig_ok, sig_detail)

        # 3. UNREGISTERED pruning
        fcm.state["mode"] = "unregistered"
        db2, devices2 = make_db(["tok-stale"])
        send_push(db2, n)
        ok &= check("relay: UNREGISTERED prunes device", devices2[0].is_active is False, f"is_active={devices2[0].is_active}")
        ok &= check("relay: commit after prune", db2.commit.called)

        # 4. FCM 500 is non-fatal
        fcm.state["mode"] = "ok"
        db3, _ = make_db(["tok-3"])
        resp = MagicMock()
        resp.status_code = 500
        resp.text = "boom"
        with patch.object(fcm_relay, "_get_access_token", return_value="cached"), \
                patch("httpx.post", return_value=resp):
            try:
                send_push(db3, n)
                ok &= check("relay: FCM 500 is non-fatal", True)
            except Exception as exc:
                ok &= check("relay: FCM 500 is non-fatal", False, str(exc))
        return bool(ok)
    finally:
        for k, v in saved.items():
            setattr(settings, k, v)
        fcm_relay._token_cache["token"] = None
        fcm_relay._token_cache["expires_at"] = 0
        oauth.stop()
        fcm.stop()


# ─── Mode: server (full HTTP path against a spawned backend) ────────────────
def _http(method: str, url: str, cookies: dict | None = None, headers: dict | None = None,
          json_body: dict | None = None) -> tuple[int, dict, dict]:
    """Minimal urllib client returning (status, json_or_{}, set_cookie_map)."""
    import urllib.error
    import urllib.request

    data = json.dumps(json_body).encode() if json_body is not None else None
    req = urllib.request.Request(url, method=method, data=data)
    if json_body is not None:
        req.add_header("Content-Type", "application/json")
    if cookies:
        req.add_header("Cookie", "; ".join(f"{k}={v}" for k, v in cookies.items()))
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    set_cookies: dict[str, str] = {}
    try:
        resp = urllib.request.urlopen(req, timeout=15)
        status = resp.status
        raw = resp.read().decode()
        set_cookie_headers = resp.headers.get_all("Set-Cookie") or []
    except urllib.error.HTTPError as exc:
        status = exc.code
        raw = exc.read().decode()
        set_cookie_headers = exc.headers.get_all("Set-Cookie") or []
    for value in set_cookie_headers:
        first = value.split(";", 1)[0]
        if "=" in first:
            ck, cv = first.split("=", 1)
            set_cookies[ck.strip()] = cv
    try:
        body = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        body = {"raw": raw[:400]}
    return status, body, set_cookies


def _merge_cookies(jar: dict, set_cookies: dict) -> None:
    jar.update(set_cookies)


def _spin_scratch_stack() -> tuple[str, str, callable]:
    """Start throwaway postgres:16 + redis:7 containers on free host ports.

    Returns (database_url, redis_url, cleanup). A native Windows PostgreSQL can
    squat 0.0.0.0:5432 (docker's proxy loses new connections), so the scratch
    stack avoids the localhost port ambiguity entirely. Images must already be
    pulled locally (no network needed).
    """
    def wait_probe(name: str, probe_cmd: list[str], timeout: float = 90.0) -> None:
        """Poll an in-container readiness probe until it exits 0."""
        deadline = time.time() + timeout
        while time.time() < deadline:
            r = subprocess.run(["docker", "exec", name] + probe_cmd, capture_output=True)
            if r.returncode == 0:
                return
            time.sleep(1.0)
        logs = subprocess.run(["docker", "logs", "--tail", "20", name], capture_output=True, text=True)
        raise RuntimeError(f"{name} not ready in {timeout}s\n{logs.stdout}\n{logs.stderr}")

    db_port, redis_port = pick_free_port(), pick_free_port()
    subprocess.run(
        ["docker", "run", "-d", "--rm", "--name", "zenova-fcm-harness-db", "-p", f"{db_port}:5432",
         "-e", "POSTGRES_USER=zenova_user", "-e", "POSTGRES_PASSWORD=zenova_pass",
         "-e", "POSTGRES_DB=zenova_db", "postgres:16-alpine"],
        check=True, capture_output=True)
    # Port may open before initdb finishes — wait for real query readiness.
    wait_probe("zenova-fcm-harness-db", ["pg_isready", "-U", "zenova_user", "-d", "zenova_db"])
    subprocess.run(
        ["docker", "run", "-d", "--rm", "--name", "zenova-fcm-harness-redis", "-p", f"{redis_port}:6379",
         "redis:7-alpine"],
        check=True, capture_output=True)
    wait_probe("zenova-fcm-harness-redis", ["redis-cli", "ping"])

    database_url = f"postgresql://zenova_user:zenova_pass@127.0.0.1:{db_port}/zenova_db"
    redis_url = f"redis://127.0.0.1:{redis_port}/0"

    def cleanup() -> None:
        for name in ("zenova-fcm-harness-db", "zenova-fcm-harness-redis"):
            subprocess.run(["docker", "rm", "-f", name], capture_output=True)

    return database_url, redis_url, cleanup


def _seed_user(database_url: str, email: str, password: str) -> str:
    """Get-or-create a throwaway school/branch/role/user for the harness.

    Returns the user_id. Idempotent: re-running resets password/mfa state.
    """
    sys.path.insert(0, str(BACKEND_DIR))
    from app.core.security import get_password_hash

    try:
        import psycopg2 as pg
    except ImportError:
        import psycopg as pg

    with pg.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM schools WHERE code = 'FCMH'")
            row = cur.fetchone()
            if row:
                school_id, branch_id = row[0], None
                cur.execute("SELECT id FROM branches WHERE school_id = %s", (school_id,))
                row = cur.fetchone()
                branch_id = row[0] if row else None
            else:
                school_id = "fcm-school-00000000000000001"
                cur.execute(
                    "INSERT INTO schools (id, name, code, is_active) VALUES (%s,%s,%s,True)",
                    (school_id, "FCM Harness School", "FCMH"))
                branch_id = "fcm-branch-00000000000000001"
                cur.execute(
                    "INSERT INTO branches (id, school_id, name, code, is_active) VALUES (%s,%s,%s,%s,True)",
                    (branch_id, school_id, "FCM Main", "FCMH-B"))

            cur.execute("SELECT id FROM roles WHERE name = 'FCM Harness Admin' AND school_id = %s", (school_id,))
            row = cur.fetchone()
            if row:
                role_id = row[0]
            else:
                role_id = "fcm-role-00000000000000001"
                cur.execute(
                    "INSERT INTO roles (id, school_id, name, is_active) VALUES (%s,%s,%s,True)",
                    (role_id, school_id, "FCM Harness Admin"))

            cur.execute("SELECT id FROM users WHERE email = %s", (email,))
            row = cur.fetchone()
            pwd_hash = get_password_hash(password)
            if row:
                user_id = row[0]
                cur.execute(
                    "UPDATE users SET hashed_password=%s, is_active=True, mfa_enabled=False, "
                    "role_id=%s, school_id=%s, branch_id=%s, deleted_at=NULL WHERE id=%s",
                    (pwd_hash, role_id, school_id, branch_id, user_id))
            else:
                user_id = "fcm-user-00000000000000001"
                cur.execute(
                    "INSERT INTO users (id, email, hashed_password, full_name, is_active, is_superuser, "
                    "is_view_only, must_change_password, role_id, school_id, branch_id, mfa_enabled, "
                    "created_at, updated_at) "
                    "VALUES (%s,%s,%s,'FCM Harness User',True,False,False,False,%s,%s,%s,False,NOW(),NOW())",
                    (user_id, email, pwd_hash, role_id, school_id, branch_id))

            cur.execute("SELECT 1 FROM user_roles WHERE user_id = %s AND role_id = %s", (user_id, role_id))
            if not cur.fetchone():
                cur.execute(
                    "INSERT INTO user_roles (id, user_id, role_id, assigned_at) VALUES (%s,%s,%s,NOW())",
                    (f"fcmur-{user_id[:8]}", user_id, role_id))

            # Clean slate for this user's push state so re-runs are deterministic.
            cur.execute("DELETE FROM push_devices WHERE user_id = %s", (user_id,))
            cur.execute("DELETE FROM notifications WHERE user_id = %s", (user_id,))
            cur.execute("DELETE FROM device_fingerprints WHERE user_id = %s", (user_id,))
    return user_id


def run_server_mode(args) -> bool:
    password = os.environ.get("FCM_HARNESS_PASSWORD", "HarnessPass123!")
    email = "fcm-harness@zenova.local"

    scratch_cleanup = None
    if args.database_url:
        database_url = args.database_url
        redis_url = args.redis_url or os.environ.get("REDIS_URL", "redis://127.0.0.1:6379/0")
    else:
        print("  spinning scratch postgres:16 + redis:7 on free ports...")
        database_url, redis_url, scratch_cleanup = _spin_scratch_stack()
        env_head = os.environ.copy()
        env_head["DATABASE_URL"] = database_url
        print("  running alembic upgrade head...")
        mig = subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"],
                             cwd=str(BACKEND_DIR), env=env_head, capture_output=True, text=True)
        if mig.returncode != 0:
            if scratch_cleanup:
                scratch_cleanup()
            print(mig.stdout[-2000:])
            print(mig.stderr[-2000:])
            return check("server: alembic upgrade head", False, f"exit {mig.returncode}")
        check("server: scratch stack + migrations ready", True)

    oauth, fcm = FakeOAuth(), FakeFCM()
    oauth.start()
    fcm.start()

    creds_json, _ = make_credentials()
    api_port = pick_free_port()
    env = os.environ.copy()
    env.update({
        "DATABASE_URL": database_url,
        "REDIS_URL": redis_url,
        "SECRET_KEY": "harness-secret-key-0123456789abcdef0123456789abcdef",
        "ENVIRONMENT": "development",
        "FEATURE_PUSH": "true",
        "FCM_PROJECT_ID": "fcm-harness",
        "FCM_CREDENTIALS_JSON": creds_json,
        "FCM_API_BASE_URL": f"http://127.0.0.1:{fcm.port}",
        "FCM_OAUTH_TOKEN_URL": f"http://127.0.0.1:{oauth.port}/token",
        "LOGIN_RATE_LIMIT": "100",
        "MFA_LOGIN_RATE_LIMIT": "100",
        "ZENOVA_LICENSE_SERVER": "",
    })

    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(api_port), "--log-level", "warning"],
        cwd=str(BACKEND_DIR), env=env,
        stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
    )
    base = f"http://127.0.0.1:{api_port}"
    ok = True
    try:
        print(f"== server mode: uvicorn :{api_port} (dev DB) -> fake OAuth/FCM ==")
        up = False
        for _ in range(60):
            try:
                status, body, _ = _http("GET", f"{base}/api/v1/health/live")
                up = status == 200
                break
            except Exception:
                time.sleep(1.0)
        if not up:
            return check("server: backend started", False, "uvicorn did not become ready in 60s")
        check("server: backend started", True)

        _seed_user(database_url, email, password)

        # 1. Login (device 1). Cookies carry the session; role is MFA-free.
        jar: dict[str, str] = {}
        status, body, set_c = _http("POST", f"{base}/api/v1/auth/login",
                                    json_body={"email": email, "password": password,
                                               "device_fingerprint": "fp-harness-device-1"})
        _merge_cookies(jar, set_c)
        ok &= check("server: login (device 1) 200", status == 200, f"status={status} body={body}")
        ok &= check("server: session cookie set", "access_token" in jar, f"cookies={list(jar)}")

        # 2. CSRF token + register device token.
        status, body, set_c = _http("GET", f"{base}/api/v1/auth/csrf-token", cookies=jar)
        _merge_cookies(jar, set_c)
        csrf = body.get("csrf_token", "")
        hdrs = {"X-CSRF-Token": csrf}
        token = "srv-tok-1"
        status, body, _ = _http("POST", f"{base}/api/v1/notifications/device-token", cookies=jar, headers=hdrs,
                                json_body={"token": token, "platform": "android"})
        ok &= check("server: register device token 200/201", status in (200, 201), f"status={status} body={body}")

        # 3. Login from a SECOND new device -> new-device alert -> FCM push.
        status, body, set_c = _http("POST", f"{base}/api/v1/auth/login",
                                    json_body={"email": email, "password": password,
                                               "device_fingerprint": "fp-harness-device-2"})
        _merge_cookies(jar, set_c)
        ok &= check("server: login (device 2) 200", status == 200, f"status={status}")
        msg = fcm.wait_for_token(token, timeout=20)
        ok &= check("server: push received for device token", msg is not None, "no FCM call for srv-tok-1 within 20s")
        if msg:
            mbody = msg["body"].get("message", {})
            ok &= check("server: push project", msg["project"] == "fcm-harness", f"got {msg['project']}")
            ok &= check("server: push is new-device alert", "new device" in (mbody.get("notification", {}).get("title", "") + mbody.get("notification", {}).get("body", "")).lower(),
                        f"title={mbody.get('notification')}")
            ok &= check("server: push data.type=device_login", mbody.get("data", {}).get("type") == "device_login", f"got {mbody.get('data')}")

        # 4. In-app inbox has the alert (source of truth even without push).
        status, body, _ = _http("GET", f"{base}/api/v1/notifications", cookies=jar)
        items = body.get("items", []) if isinstance(body, dict) else []
        ok &= check("server: inbox has device_login notification",
                    status == 200 and any(i.get("notification_type") == "device_login" for i in items),
                    f"status={status} types={[i.get('notification_type') for i in items][:5]}")

        # 5. UNREGISTERED pruning through the real API + DB.
        fcm.state["mode"] = "unregistered"
        _http("POST", f"{base}/api/v1/auth/login",
              json_body={"email": email, "password": password, "device_fingerprint": "fp-harness-device-3"})
        try:
            import psycopg2 as pg
        except ImportError:
            import psycopg as pg
        pruned = False
        deadline = time.time() + 15
        while time.time() < deadline and not pruned:
            with pg.connect(database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT is_active FROM push_devices WHERE token = %s", (token,))
                    row = cur.fetchone()
                    pruned = bool(row and row[0] is False)
            if not pruned:
                time.sleep(0.5)
        ok &= check("server: UNREGISTERED prunes device in DB", pruned, "push_devices.is_active still True")
        fcm.state["mode"] = "ok"
        return bool(ok)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
        oauth.stop()
        fcm.stop()
        if scratch_cleanup:
            scratch_cleanup()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--mode", choices=["relay", "server", "all"], default="relay")
    parser.add_argument("--database-url", default=None, help="Override DATABASE_URL for server mode")
    parser.add_argument("--redis-url", default=None, help="Override REDIS_URL for server mode")
    args = parser.parse_args()

    sys.path.insert(0, str(BACKEND_DIR))
    modes = ["relay", "server"] if args.mode == "all" else [args.mode]
    all_ok = True
    for mode in modes:
        all_ok &= run_relay_mode() if mode == "relay" else run_server_mode(args)
    passed = sum(1 for r in RESULTS if r["ok"])
    print(json.dumps({"passed": passed, "failed": len(RESULTS) - passed, "results": RESULTS}, indent=2))
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
