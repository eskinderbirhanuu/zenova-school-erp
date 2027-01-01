#!/usr/bin/env python3
"""A2 license lifecycle probe for the ZENOVA Control Center.

Re-runnable validation of the license lifecycle (issue -> terms -> suspend ->
activate -> renew -> revoke -> cleanup) plus audit and key-masking checks.
Standard library only so it runs on a stock server python.

Modes
  own isolated stack (docker bootstrap):
    python scripts/opencode/a2_probe.py \
        --base-url http://localhost:18001/api/v1 \
        --bootstrap-container zenova-oc-a2-cc-backend-1 \
        --ls-url http://localhost:18012/api/v1 \
        --json-out docs/ai-notes/opencode/TEST_EVIDENCE/a2/a2_probe_own_stack.json

  an already-bootstrapped server (read-only first login not supported here):
    A2_TOKEN=<full-scope admin bearer> python scripts/opencode/a2_probe.py \
        --base-url https://www.control.zenova.test/api/v1 \
        --cacert deploy/certs/zenova-local-root.crt \
        --connect-ip <address>

Secrets are never printed or written: passwords, tokens, TOTP secrets and raw
license keys stay in memory; license keys are shown masked (prefix + last 4).
The probe creates throwaway records named OC-TEST-<date>-<n> and removes them
through the API at the end when the API allows it.
"""
import argparse
import base64
import hashlib
import hmac
import http.client
import json
import os
import secrets
import socket
import ssl
import struct
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit


# --------------------------------------------------------------------------
# secrets / masking
# --------------------------------------------------------------------------

def mask_key(key):
    """Never show a raw license key: keep the short ZNV-type prefix + last 4."""
    if not key:
        return "<missing>"
    text = str(key)
    if len(text) <= 14:
        return "*" * len(text)
    return f"{text[:6]}...{text[-4:]} (len={len(text)})"


def redact(text, raw_keys):
    out = str(text)
    for key in raw_keys or []:
        if key:
            out = out.replace(key, mask_key(key))
    return out


def gen_password(email):
    """Strong random password that passes admin_auth.validate_new_password."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%+="
    while True:
        raw = "".join(secrets.choice(alphabet) for _ in range(28))
        pwd = "Zq9!" + raw
        if (len(pwd) >= 12 and any(c.islower() for c in pwd)
                and any(c.isupper() for c in pwd) and any(c.isdigit() for c in pwd)
                and any(not c.isalnum() for c in pwd)):
            local = (email or "").split("@")[0].lower()
            if not (local and len(local) >= 4 and local in pwd.lower()):
                return pwd


# --------------------------------------------------------------------------
# single-factor helpers: time + TOTP
# --------------------------------------------------------------------------

def utcnow():
    return datetime.now(timezone.utc)


def iso_in(days):
    return (utcnow() + timedelta(days=days)).replace(microsecond=0).isoformat()


def parse_ts(value):
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def same_ts(a, b, tolerance=2.0):
    da, db = parse_ts(a), parse_ts(b)
    if da is None or db is None:
        return False
    return abs((da - db).total_seconds()) <= tolerance


def totp_code(secret, at=None):
    """RFC 6238 TOTP (SHA1, 6 digits, 30 s) for the bootstrap MFA step."""
    clean = "".join((secret or "").split()).upper()
    padded = clean + "=" * ((8 - len(clean) % 8) % 8)
    key = base64.b32decode(padded)
    counter = int((at if at is not None else time.time()) // 30)
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return f"{number % 1000000:06d}"


# --------------------------------------------------------------------------
# HTTP client (plain stdlib, optional IP-pinned connection for split DNS)
# --------------------------------------------------------------------------

class _HTTPSViaIP(http.client.HTTPSConnection):
    def __init__(self, host, port, ip, context, timeout):
        super().__init__(host, port, timeout=timeout, context=context)
        self._connect_ip = ip

    def connect(self):
        sock = socket.create_connection((self._connect_ip, self.port), self.timeout)
        self.sock = self._context.wrap_socket(sock, server_hostname=self.host)


class _HTTPViaIP(http.client.HTTPConnection):
    def __init__(self, host, port, ip, timeout):
        super().__init__(host, port, timeout=timeout)
        self._connect_ip = ip

    def connect(self):
        self.sock = socket.create_connection((self._connect_ip, self.port), self.timeout)


class HttpClient:
    def __init__(self, base_url, cacert=None, connect_ip=None, timeout=20):
        parts = urlsplit(base_url.rstrip("/"))
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError("invalid --base-url")
        self.scheme = parts.scheme
        self.host = parts.hostname
        self.port = parts.port or (443 if self.scheme == "https" else 80)
        self.base_path = parts.path.rstrip("/")
        self.connect_ip = connect_ip
        self.timeout = timeout
        self.ssl_ctx = None
        if self.scheme == "https":
            self.ssl_ctx = ssl.create_default_context(cafile=cacert) if cacert else ssl.create_default_context()

    def _connection(self):
        if self.scheme == "https":
            if self.connect_ip:
                return _HTTPSViaIP(self.host, self.port, self.connect_ip, self.ssl_ctx, self.timeout)
            return http.client.HTTPSConnection(self.host, self.port, timeout=self.timeout, context=self.ssl_ctx)
        if self.connect_ip:
            return _HTTPViaIP(self.host, self.port, self.connect_ip, self.timeout)
        return http.client.HTTPConnection(self.host, self.port, timeout=self.timeout)

    def request(self, method, path, body=None, token=None, headers=None):
        url_path = self.base_path + path
        hdrs = {"Accept": "application/json", "User-Agent": "zenova-opencode-a2-probe"}
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            hdrs["Content-Type"] = "application/json"
        if token:
            hdrs["Authorization"] = "Bearer " + token
        if headers:
            hdrs.update(headers)
        conn = self._connection()
        try:
            conn.request(method, url_path, body=data, headers=hdrs)
            resp = conn.getresponse()
            raw = resp.read()
            status = resp.status
        finally:
            conn.close()
        text = raw.decode("utf-8", "replace")
        try:
            parsed = json.loads(text) if text else None
        except ValueError:
            parsed = None
        return status, parsed, text


# --------------------------------------------------------------------------
# own-stack docker bootstrap (never prints or stores the one-time password)
# --------------------------------------------------------------------------

def _docker_exec(container, args, timeout=120):
    proc = subprocess.run(
        ["docker", "exec", container] + args,
        capture_output=True, text=True, timeout=timeout,
    )
    return proc.returncode, proc.stdout, proc.stderr


def bootstrap_admin_via_docker(container, email):
    """Create (or reset) the DB super admin and return the one-time password.

    Uses the container's own CLI. The password file is read into memory and
    deleted inside the container; no secret is printed.
    """
    path = "/tmp/oc_a2_bootstrap.txt"
    rc, out, err = _docker_exec(
        container, ["python", "-m", "app.cli", "create-admin", "--email", email, "--output", path, "--quiet"]
    )
    if rc != 0:
        # A super admin already exists (own-stack re-run): clear MFA and issue
        # a fresh one-time password so the bootstrap flow is reproducible.
        _docker_exec(container, ["python", "-m", "app.cli", "reset-mfa", "--email", email])
        rc2, out2, err2 = _docker_exec(
            container,
            ["python", "-m", "app.cli", "reset-admin-password", "--email", email, "--output", path, "--quiet"],
        )
        if rc2 != 0:
            raise RuntimeError("bootstrap via CLI failed: " + redact((err2 or out2 or "").strip()[:300], []))
    try:
        rc3, content, _ = _docker_exec(container, ["cat", path])
        if rc3 != 0:
            raise RuntimeError("bootstrap password file unreadable")
        password = None
        for line in content.splitlines():
            if line.startswith("Password:"):
                password = line.split(":", 1)[1].strip()
        if not password:
            raise RuntimeError("bootstrap password file missing Password line")
        return password
    finally:
        _docker_exec(container, ["rm", "-f", path])


def ensure_auth(http_client, args, check, info):
    """Return (full_scope_token, email). Never logs credentials/tokens."""
    if args.token:
        st, data, _ = http_client.request("POST", "/auth/verify", token=args.token)
        if st != 200 or not (data or {}).get("valid"):
            raise RuntimeError(f"provided token rejected by /auth/verify (HTTP {st})")
        st_me, me, _ = http_client.request("GET", "/auth/me", token=args.token)
        email = (me or {}).get("email") or args.email or ""
        return args.token, email

    if args.bootstrap_container:
        email = args.bootstrap_email or args.email or "admin@oc.test"
        password = bootstrap_admin_via_docker(args.bootstrap_container, email)
        st, data, _ = http_client.request("POST", "/auth/login", {"email": email, "password": password})
        if st != 200 or not (data or {}).get("access_token"):
            raise RuntimeError(f"bootstrap login failed (HTTP {st})")
        token = data["access_token"]
        if data.get("must_change_password"):
            new_password = gen_password(email)
            st, data, _ = http_client.request(
                "POST", "/auth/change-password",
                {"current_password": password, "new_password": new_password},
                token=token,
            )
            if st != 200 or not (data or {}).get("access_token"):
                raise RuntimeError(f"change-password failed (HTTP {st})")
            password = new_password
            token = data["access_token"]
        if data.get("mfa_setup_required") and data.get("next_step") == "mfa_setup":
            st, setup, _ = http_client.request("POST", "/auth/mfa/setup", token=token)
            if st != 200 or not (setup or {}).get("secret"):
                raise RuntimeError(f"mfa setup failed (HTTP {st})")
            secret = setup["secret"]
            confirmed = None
            for _ in range(2):
                code = totp_code(secret)
                st, confirmed, _ = http_client.request("POST", "/auth/mfa/confirm", {"code": code}, token=token)
                if st == 200:
                    break
                time.sleep(1.5)
            if not confirmed or not confirmed.get("access_token"):
                raise RuntimeError("mfa confirm failed")
            if len(confirmed.get("recovery_codes") or []) != 10:
                info("auth.recovery_codes", f"count={len(confirmed.get('recovery_codes') or [])}")
            token = confirmed["access_token"]
        elif data.get("next_step") == "mfa_verify":
            raise RuntimeError("bootstrap admin already has MFA; reset-mfa should have cleared it")
        st, verify, _ = http_client.request("POST", "/auth/verify", token=token)
        if st != 200 or not (verify or {}).get("valid"):
            raise RuntimeError(f"bootstrap token is not full-scope (HTTP {st})")
        return token, email

    email = args.email or os.environ.get("A2_EMAIL", "")
    password = args.password or os.environ.get("A2_PASSWORD", "")
    if not email or not password:
        raise RuntimeError("no credentials: pass --token or --email/--password (or A2_* env)")
    totp = args.totp_code or os.environ.get("A2_TOTP_CODE", "")
    secret = args.totp_secret or os.environ.get("A2_TOTP_SECRET", "")
    if not totp and secret:
        totp = totp_code(secret)
    body = {"email": email, "password": password}
    if totp:
        body["totp_code"] = totp
    st, data, _ = http_client.request("POST", "/auth/login", body)
    if st != 200:
        raise RuntimeError(f"login failed (HTTP {st})")
    if data.get("must_change_password") or data.get("mfa_setup_required") or data.get("next_step") in ("change_password", "mfa_setup", "mfa_verify"):
        raise RuntimeError(
            "login answered with a setup step; complete the first login in the browser and use a full-scope --token"
        )
    token = data.get("access_token")
    st, verify, _ = http_client.request("POST", "/auth/verify", token=token)
    if st != 200 or not (verify or {}).get("valid"):
        raise RuntimeError(f"login token is not full-scope (HTTP {st})")
    st_me, me, _ = http_client.request("GET", "/auth/me", token=token)
    return token, (me or {}).get("email") or email


class AuthorityClient:
    """Optional direct view of the license authority (own stack only)."""

    def __init__(self, base_url, email, password, timeout=20):
        self.http = HttpClient(base_url, timeout=timeout)
        self._email = email
        self._password = password
        self._token = None

    def token(self):
        if self._token:
            return self._token
        st, data, _ = self.http.request("POST", "/auth/login", {"email": self._email, "password": self._password})
        if st != 200 or not (data or {}).get("access_token"):
            raise RuntimeError(f"license authority login failed (HTTP {st})")
        self._token = data["access_token"]
        return self._token

    def verify(self, raw_key):
        try:
            st, data, _ = self.http.request("POST", "/license/verify", {"key": raw_key}, token=self.token())
        except Exception as exc:  # noqa: BLE001 - report without secrets
            return {"valid": False, "message": f"authority query failed: {type(exc).__name__}"}
        if st != 200 or not isinstance(data, dict):
            return {"valid": False, "message": f"authority HTTP {st}"}
        return data


# --------------------------------------------------------------------------
# probe
# --------------------------------------------------------------------------

def run(args):
    client = HttpClient(args.base_url, cacert=args.cacert, connect_ip=args.connect_ip, timeout=args.timeout)
    results = []

    def check(name, ok, detail=""):
        status = "PASS" if ok else "FAIL"
        results.append({"name": name, "status": status, "detail": detail})
        print(f"{status}  {name}  {detail}")
        return bool(ok)

    def info(name, detail=""):
        results.append({"name": name, "status": "INFO", "detail": detail})
        print(f"INFO  {name}  {detail}")

    def finish(exit_code=None):
        passed = sum(1 for r in results if r["status"] == "PASS")
        failed = sum(1 for r in results if r["status"] == "FAIL")
        infos = sum(1 for r in results if r["status"] == "INFO")
        summary = {"label": args.label, "generated_at": utcnow().isoformat(), "pass": passed, "fail": failed, "info": infos}
        print(f"SUMMARY {args.label}: PASS={passed} FAIL={failed} INFO={infos}")
        if args.json_out:
            payload = {"summary": summary, "checks": results}
            os.makedirs(os.path.dirname(os.path.abspath(args.json_out)), exist_ok=True)
            with open(args.json_out, "w", encoding="utf-8", newline="\n") as fh:
                json.dump(payload, fh, indent=2, ensure_ascii=True)
                fh.write("\n")
        if exit_code is None:
            exit_code = 0 if failed == 0 else 1
        return exit_code

    raw_keys = []

    # 1. health ------------------------------------------------------------
    st, data, _ = client.request("GET", "/health/live")
    check("health.live", st == 200, f"HTTP {st} status={(data or {}).get('status') if isinstance(data, dict) else None}")
    st, data, _ = client.request("GET", "/health/ready")
    check("health.ready", st == 200, f"HTTP {st} status={(data or {}).get('status') if isinstance(data, dict) else None}")

    # 2. auth --------------------------------------------------------------
    try:
        token, admin_email = ensure_auth(client, args, check, info)
        st, data, _ = client.request("POST", "/auth/verify", token=token)
        check("auth.full_scope", st == 200 and bool((data or {}).get("valid")), f"HTTP {st} email={admin_email}")
    except Exception as exc:  # noqa: BLE001
        check("auth.full_scope", False, redact(str(exc), []))
        return finish(1)

    def req(method, path, body=None, auth=True):
        return client.request(method, path, body, token=token if auth else None)

    authority = None
    if args.ls_url and args.ls_email and args.ls_password:
        try:
            authority = AuthorityClient(args.ls_url, args.ls_email, args.ls_password, timeout=args.timeout)
            authority.token()
        except Exception as exc:  # noqa: BLE001
            authority = None
            info("authority.direct", f"unavailable ({type(exc).__name__}); authority-view checks skipped")
    else:
        info("authority.direct", "not configured; authority-view checks skipped")

    def authority_check(name, fn):
        """Run an authority-view assertion, or record INFO when not configured."""
        if authority is None:
            info(name, "authority view not configured")
            return None
        av = authority.verify(license_key_holder["key"])
        ok, detail = fn(av or {})
        return check(name, ok, detail)

    license_key_holder = {"key": ""}

    # 3. throwaway records -------------------------------------------------
    date_s = utcnow().strftime("%Y%m%d")
    n_a = args.record_number if args.record_number is not None else secrets.randbelow(800) + 100
    n_b = n_a + 1

    def school_fields(n):
        return {
            "name": f"OC-TEST-{date_s}-{n}",
            "domain": f"oc-test-{date_s}-{n}.example.com",
            "email": f"oc-test-{date_s}-{n}@example.com",
            "school_code": f"OC-{date_s}-{n}",
        }

    fields_a = school_fields(n_a)
    fields_b = school_fields(n_b)

    st, cust_a, text = req("POST", "/customers", {**fields_a, "notes": "OC-TEST throwaway (A2 probe A)"})
    created_a = st in (200, 201) and isinstance(cust_a, dict) and cust_a.get("id")
    check("customer.create", bool(created_a), f"HTTP {st} name={fields_a['name']}")
    if not created_a:
        info("run.aborted", "customer create failed; lifecycle checks skipped")
        return finish(1)
    cust_a_id = cust_a["id"]

    # 4. generate license --------------------------------------------------
    exp1 = iso_in(180)
    st, lic, text = req("POST", "/licenses/generate-key", {
        "customer_id": cust_a_id,
        "license_type": "main",
        "plan": "standard",
        "seats": 25,
        "expires_at": exp1,
        "notes": "OC-TEST throwaway license A",
    })
    key_a = (lic or {}).get("license_key", "") if isinstance(lic, dict) else ""
    if key_a:
        raw_keys.append(key_a)
        license_key_holder["key"] = key_a
    lic_a_id = (lic or {}).get("id") if isinstance(lic, dict) else None
    std_features = {"qr": True, "nfc": False, "id_card": False, "import": True}
    gen_ok = (st == 201 and bool(lic_a_id) and key_a.startswith("ZNV-")
              and lic.get("status") == "active" and lic.get("is_active") is True
              and lic.get("effective_status") == "active" and lic.get("plan") == "standard"
              and lic.get("seats") == 25 and (lic.get("features") or {}) == std_features)
    check("license.generate", gen_ok,
          f"HTTP {st} id={lic_a_id} key={mask_key(key_a)} status={(lic or {}).get('status')} "
          f"is_active={(lic or {}).get('is_active')} effective={(lic or {}).get('effective_status')} "
          f"features={(lic or {}).get('features')}")
    if not lic_a_id or not key_a:
        return finish(1)

    # 5. masking on read endpoints ----------------------------------------
    st, detail, text = req("GET", f"/licenses/{lic_a_id}")
    leaked = key_a in text
    check("license.detail_masked", st == 200 and not leaked,
          f"HTTP {st} full_key_in_body={leaked} masked={mask_key(key_a)}")
    st, listing, text = req("GET", f"/licenses?customer_id={cust_a_id}")
    leaked = key_a in text
    check("license.list_masked", st == 200 and not leaked,
          f"HTTP {st} full_key_in_body={leaked} total={(listing or {}).get('total')}")

    def validate_public(key):
        return req("POST", "/licenses/validate-public",
                   {"license_key": key, "school_id": str(cust_a_id), "domain": fields_a["domain"]}, auth=False)

    st, val, text = validate_public(key_a)
    val = val or {}
    check("validate.initial", st == 200 and val.get("valid") is True and val.get("license_type") == "main"
          and val.get("plan") == "standard" and val.get("seats") == 25
          and (val.get("features") or {}) == std_features and "license server" in (val.get("message") or ""),
          f"HTTP {st} valid={val.get('valid')} plan={val.get('plan')} seats={val.get('seats')} "
          f"features={val.get('features')} msg={val.get('message')}")

    if authority is not None:
        av = authority.verify(key_a)
        check("authority.initial", av.get("valid") is True and av.get("max_users") == 25 and av.get("plan") == "standard"
              and (av.get("features") or {}) == std_features,
              f"valid={av.get('valid')} max_users={av.get('max_users')} plan={av.get('plan')} features={av.get('features')}")

    # 6. PATCH terms (seats + plan + features) -----------------------------
    new_features = {"qr": True, "nfc": True, "id_card": False, "import": True}
    st, patched, text = req("PATCH", f"/licenses/{lic_a_id}",
                            {"seats": 40, "plan": "premium", "features": new_features})
    leaked = key_a in text
    check("patch.terms_local", st == 200 and patched.get("seats") == 40 and patched.get("plan") == "premium"
          and (patched.get("features") or {}) == new_features and not leaked,
          f"HTTP {st} seats={(patched or {}).get('seats')} plan={(patched or {}).get('plan')} "
          f"features={(patched or {}).get('features')} full_key_in_body={leaked}")

    authority_check("patch.terms_authority", lambda av: (
        av.get("valid") is True and av.get("max_users") == 40 and av.get("plan") == "premium"
        and (av.get("features") or {}) == new_features,
        f"valid={av.get('valid')} max_users={av.get('max_users')} plan={av.get('plan')} features={av.get('features')}",
    ))

    st, val, _ = validate_public(key_a)
    val = val or {}
    check("validate.after_patch", st == 200 and val.get("valid") is True and val.get("plan") == "premium"
          and val.get("seats") == 40 and (val.get("features") or {}) == new_features,
          f"HTTP {st} valid={val.get('valid')} plan={val.get('plan')} seats={val.get('seats')} features={val.get('features')}")

    # 7. PATCH expiry only -------------------------------------------------
    exp2 = iso_in(240)
    st, p2, _ = req("PATCH", f"/licenses/{lic_a_id}", {"expires_at": exp2})
    check("patch.expiry_local", st == 200 and same_ts((p2 or {}).get("expires_at"), exp2),
          f"HTTP {st} expires_at={(p2 or {}).get('expires_at')} want={exp2}")

    def _expiry_authority(av):
        return (av.get("valid") is True and same_ts(av.get("valid_until"), exp2),
                f"valid={av.get('valid')} authority_valid_until={av.get('valid_until')} want={exp2}")

    authority_check("patch.expiry_authority", _expiry_authority)

    # 8. PATCH status (no silent divergence from is_active / authority) ----
    st, ps, _ = req("PATCH", f"/licenses/{lic_a_id}", {"status": "suspended"})
    ps = ps or {}
    check("patch.status_suspend_local", st == 200 and ps.get("status") == "suspended"
          and ps.get("is_active") is False and ps.get("effective_status") == "suspended",
          f"HTTP {st} status={ps.get('status')} is_active={ps.get('is_active')} effective={ps.get('effective_status')}")

    authority_check("patch.status_suspend_authority", lambda av: (
        av.get("valid") is False and av.get("status") == "suspended",
        f"valid={av.get('valid')} status={av.get('status')} msg={av.get('message')}",
    ))

    st, pa, _ = req("PATCH", f"/licenses/{lic_a_id}", {"status": "active"})
    pa = pa or {}
    check("patch.status_active_local", st == 200 and pa.get("status") == "active"
          and pa.get("is_active") is True and pa.get("effective_status") == "active",
          f"HTTP {st} status={pa.get('status')} is_active={pa.get('is_active')} effective={pa.get('effective_status')}")

    authority_check("patch.status_active_authority", lambda av: (
        av.get("valid") is True and av.get("status") == "active",
        f"valid={av.get('valid')} status={av.get('status')} msg={av.get('message')}",
    ))

    st, bad_status, _ = req("PATCH", f"/licenses/{lic_a_id}", {"status": "bogus"})
    check("patch.invalid_status_rejected", 400 <= st < 500, f"HTTP {st} (want 4xx, not 5xx)")

    st, bad_exp, _ = req("PATCH", f"/licenses/{lic_a_id}", {"expires_at": "not-a-date"})
    check("patch.invalid_expiry_rejected", 400 <= st < 500, f"HTTP {st} (want 4xx, not 5xx)")

    # 9. suspend endpoint --------------------------------------------------
    st, sus, _ = req("POST", f"/licenses/{lic_a_id}/suspend")
    sus = sus or {}
    check("suspend.local", st == 200 and sus.get("status") == "suspended"
          and sus.get("is_active") is False and sus.get("effective_status") == "suspended",
          f"HTTP {st} status={sus.get('status')} is_active={sus.get('is_active')} effective={sus.get('effective_status')}")

    authority_check("suspend.authority", lambda av: (
        av.get("valid") is False and "suspended" in (av.get("message") or "").lower(),
        f"valid={av.get('valid')} status={av.get('status')} msg={av.get('message')}",
    ))

    st, val, _ = validate_public(key_a)
    val = val or {}
    check("suspend.validate_public_false", st == 200 and val.get("valid") is False and val.get("status") == "suspended",
          f"HTTP {st} valid={val.get('valid')} status={val.get('status')} msg={val.get('message')}")

    # 10. activate endpoint ------------------------------------------------
    st, act, _ = req("POST", f"/licenses/{lic_a_id}/activate")
    act = act or {}
    check("activate.local", st == 200 and act.get("status") == "active"
          and act.get("is_active") is True and act.get("effective_status") == "active",
          f"HTTP {st} status={act.get('status')} is_active={act.get('is_active')} effective={act.get('effective_status')}")

    authority_check("activate.authority", lambda av: (
        av.get("valid") is True and av.get("status") == "active",
        f"valid={av.get('valid')} status={av.get('status')} msg={av.get('message')}",
    ))

    st, val, _ = validate_public(key_a)
    val = val or {}
    check("activate.validate_public_true", st == 200 and val.get("valid") is True,
          f"HTTP {st} valid={val.get('valid')} msg={val.get('message')}")

    # 11. renew ------------------------------------------------------------
    exp3 = iso_in(365)
    st, ren, _ = req("POST", f"/licenses/{lic_a_id}/renew", {"expires_at": exp3})
    ren = ren or {}
    check("renew.local", st == 200 and ren.get("status") == "active" and same_ts(ren.get("expires_at"), exp3),
          f"HTTP {st} status={ren.get('status')} expires_at={ren.get('expires_at')} want={exp3}")

    authority_check("renew.authority", lambda av: (
        av.get("valid") is True and same_ts(av.get("valid_until"), exp3),
        f"valid={av.get('valid')} authority_valid_until={av.get('valid_until')} want={exp3}",
    ))

    st, val, _ = validate_public(key_a)
    val = val or {}
    check("renew.validate_public_true", st == 200 and val.get("valid") is True,
          f"HTTP {st} valid={val.get('valid')} msg={val.get('message')}")

    # 12. revoke -----------------------------------------------------------
    st, rev, _ = req("POST", f"/licenses/{lic_a_id}/revoke")
    rev = rev or {}
    check("revoke.local", st == 200 and rev.get("status") == "revoked"
          and rev.get("is_active") is False and bool(rev.get("revoked_at")) and rev.get("effective_status") == "revoked",
          f"HTTP {st} status={rev.get('status')} is_active={rev.get('is_active')} effective={rev.get('effective_status')}")

    authority_check("revoke.authority", lambda av: (
        av.get("valid") is False and "revoked" in (av.get("message") or "").lower(),
        f"valid={av.get('valid')} status={av.get('status')} msg={av.get('message')}",
    ))

    st, val, _ = validate_public(key_a)
    val = val or {}
    check("revoke.validate_public_false", st == 200 and val.get("valid") is False and val.get("status") == "revoked",
          f"HTTP {st} valid={val.get('valid')} status={val.get('status')} msg={val.get('message')}")

    # 13. revoked is permanent: activate/renew must refuse -----------------
    st, act2, _ = req("POST", f"/licenses/{lic_a_id}/activate")
    st_get, after_get, _ = req("GET", f"/licenses/{lic_a_id}")
    after_get = after_get or {}
    check("revoked.activate_rejected", 400 <= st < 500 and after_get.get("status") == "revoked"
          and after_get.get("is_active") is False,
          f"HTTP {st} status_after={after_get.get('status')} is_active={after_get.get('is_active')}")
    if not (400 <= st < 500):
        req("POST", f"/licenses/{lic_a_id}/revoke")  # restore local revoked state for cleanup

    authority_check("revoked.activate_authority_stays_revoked", lambda av: (
        av.get("valid") is False and "revoked" in (av.get("message") or "").lower(),
        f"valid={av.get('valid')} status={av.get('status')} msg={av.get('message')}",
    ))

    st_before, ren_before, _ = req("GET", f"/licenses/{lic_a_id}")
    st, ren2, _ = req("POST", f"/licenses/{lic_a_id}/renew", {"expires_at": iso_in(400)})
    st_after, ren_after, _ = req("GET", f"/licenses/{lic_a_id}")
    unchanged = same_ts((ren_after or {}).get("expires_at"), (ren_before or {}).get("expires_at"))
    check("revoked.renew_rejected", 400 <= st < 500 and (ren_after or {}).get("status") == "revoked" and unchanged,
          f"HTTP {st} status_after={(ren_after or {}).get('status')} expires_unchanged={unchanged}")

    # 14. school-with-license path + audit leak ----------------------------
    exp_b = iso_in(90)
    st, swl, text = req("POST", "/customers/school-with-license", {
        **fields_b,
        "license_type": "main",
        "plan": "standard",
        "seats": 15,
        "expires_at": exp_b,
        "features": {"qr": True, "nfc": False, "id_card": False, "import": True},
    })
    swl = swl if isinstance(swl, dict) else {}
    key_b = swl.get("license_key") or ""
    if key_b:
        raw_keys.append(key_b)
    cust_b = swl.get("customer") or {}
    lic_b = swl.get("license") or {}
    cust_b_id, lic_b_id = cust_b.get("id"), lic_b.get("id")
    check("school_with_license.create", st in (200, 201) and bool(cust_b_id) and bool(lic_b_id) and key_b.startswith("ZNV-"),
          f"HTTP {st} customer_id={cust_b_id} license_id={lic_b_id} key={mask_key(key_b)} license_type={(lic_b or {}).get('license_type')}")

    # 15. audit ------------------------------------------------------------
    st, audit_all, text = req("GET", "/licenses/audit?limit=100")
    events = (audit_all or {}).get("events") or []
    our_ids = {str(lic_a_id), str(cust_a_id)}
    if lic_b_id:
        our_ids.add(str(lic_b_id))
    if cust_b_id:
        our_ids.add(str(cust_b_id))
    ours = [e for e in events
            if e.get("entity_type") in ("license", "school") and str(e.get("entity_id")) in our_ids]
    actions = sorted({e.get("action", "") for e in ours})
    check("audit.events_present", st == 200 and len(ours) >= 6,
          f"HTTP {st} events_total_page={len(events)} ours={len(ours)} actions={actions}")

    st1, audit_one, _ = req("GET", "/licenses/audit?limit=1")
    total_one = (audit_one or {}).get("total")
    expected_min = len(events) if len(events) < 100 else 100
    check("audit.total_is_overall", st1 == 200 and isinstance(total_one, int) and total_one >= expected_min,
          f"HTTP {st1} total_with_limit_1={total_one} events_on_full_page={len(events)}")

    actors = sorted({str(e.get("actor")) for e in ours})
    actor_ok = bool(ours) and all(str(e.get("actor") or "").lower() == admin_email.lower() for e in ours)
    check("audit.actor_is_admin_email", actor_ok, f"actors={actors} want={admin_email}")

    ips = sorted({str(e.get("ip")) for e in ours})
    ip_ok = bool(ours) and all(bool(str(e.get("ip") or "").strip()) for e in ours)
    check("audit.ip_recorded", ip_ok, f"ips={ips}")

    raw_in_audit = any((k and k in text) for k in raw_keys)
    check("audit.no_raw_key_in_detail", st == 200 and not raw_in_audit,
          f"HTTP {st} raw_key_present={raw_in_audit}")

    # 16. cleanup via API --------------------------------------------------
    # active license must not be deletable
    if lic_b_id:
        st, _, text = req("DELETE", f"/licenses/{lic_b_id}")
        check("cleanup.delete_active_license_guarded", st == 409, f"HTTP {st} (want 409)")
        if 400 <= st < 500 and st != 409:
            info("cleanup.note", f"active license delete answered HTTP {st}")

    def try_delete(path):
        st, data, text = req("DELETE", path)
        return st in (200, 204), st

    if lic_b_id:
        req("POST", f"/licenses/{lic_b_id}/revoke")
        ok_b, st_b = try_delete(f"/licenses/{lic_b_id}")
    else:
        ok_b, st_b = True, 0
    ok_a, st_a = try_delete(f"/licenses/{lic_a_id}")
    check("cleanup.license_delete", ok_a and ok_b,
          f"license_a HTTP {st_a} license_b HTTP {st_b}")

    if ok_a and ok_b:
        ok_ca, st_ca = try_delete(f"/customers/{cust_a_id}")
        ok_cb, st_cb = (try_delete(f"/customers/{cust_b_id}") if cust_b_id else (True, 0))
        check("cleanup.customer_delete", ok_ca and ok_cb, f"customer_a HTTP {st_ca} customer_b HTTP {st_cb}")
        st_s, search, _ = req("GET", "/customers?search=OC-TEST-" + date_s + "&limit=100")
        leftovers = [c for c in ((search or {}).get("items") or []) if c.get("name") in (fields_a["name"], fields_b["name"])]
        check("cleanup.no_leftover_records", st_s == 200 and not leftovers, f"HTTP {st_s} leftovers={len(leftovers)}")
    else:
        # Before the delete endpoint exists, verify the documented guard holds.
        st_c, data_c, _ = req("DELETE", f"/customers/{cust_a_id}")
        check("cleanup.customer_delete", False,
              f"HTTP {st_c} (guard blocks school delete while its license remains; cleanup needs license delete)")
        req("GET", "/licenses/audit?limit=1")  # keep connection warm

    return finish()


def main(argv=None):
    parser = argparse.ArgumentParser(description="ZENOVA Control Center A2 license lifecycle probe")
    parser.add_argument("--base-url", required=True, help="Control Center API base, e.g. http://localhost:18001/api/v1")
    parser.add_argument("--cacert", default="", help="CA certificate for a private HTTPS CA")
    parser.add_argument("--connect-ip", default="", help="Connect to this address while keeping TLS SNI/hostname")
    parser.add_argument("--timeout", type=float, default=20.0)
    parser.add_argument("--label", default="run", help="Label stored in the JSON evidence summary")
    parser.add_argument("--json-out", default="", help="Write masked machine-readable evidence here")
    parser.add_argument("--record-number", type=int, default=None, help="Use a fixed OC-TEST-<date>-<n> number")
    parser.add_argument("--token", default=os.environ.get("A2_TOKEN", ""), help="Full-scope admin bearer token")
    parser.add_argument("--email", default=os.environ.get("A2_EMAIL", ""))
    parser.add_argument("--password", default=os.environ.get("A2_PASSWORD", ""))
    parser.add_argument("--totp-secret", default=os.environ.get("A2_TOTP_SECRET", ""))
    parser.add_argument("--totp-code", default=os.environ.get("A2_TOTP_CODE", ""))
    parser.add_argument("--bootstrap-container", default="", help="Own-stack mode: docker container with the CC backend CLI")
    parser.add_argument("--bootstrap-email", default="admin@oc.test")
    parser.add_argument("--ls-url", default=os.environ.get("A2_LS_URL", ""), help="Optional license authority API base")
    parser.add_argument("--ls-email", default=os.environ.get("A2_LS_EMAIL", ""))
    parser.add_argument("--ls-password", default=os.environ.get("A2_LS_PASSWORD", ""))
    args = parser.parse_args(argv)
    try:
        return run(args)
    except Exception as exc:  # noqa: BLE001 - never dump secrets on failure
        print(f"FATAL {type(exc).__name__}: {redact(str(exc)[:300], [])}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
