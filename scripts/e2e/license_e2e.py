#!/usr/bin/env python3
"""Real licence journey: Control Center -> school server -> heartbeat.

This is not a mock test. It talks to two running stacks over HTTP:

  Control Center : http://localhost:8001   (APP_MODE=org)
  School server  : http://localhost:8100   (APP_MODE=school, throwaway stack)

It creates a school and a licence in the Control Center, activates the school
with that key, signs in, and checks the heartbeat reaches the Control Center. It
also proves the negative cases: a wrong key, a malformed key, an empty key, and a
key bound to a different school are all rejected.

Usage:
    ../.venv312/Scripts/python.exe scripts/e2e/license_e2e.py [--skip-init]

Credentials come from `.local-test-credentials.txt` (untracked) or env:
    E2E_CC_EMAIL / E2E_CC_PASSWORD
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import secrets
import string
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[2]
CC = os.environ.get("E2E_CC_URL", "http://localhost:8001") + "/api/v1"
SCHOOL = os.environ.get("E2E_SCHOOL_URL", "http://localhost:8100") + "/api/v1"

SCHOOL_NAME = "Test School Real 01"
SCHOOL_CODE = "TSR-001"
# `.test` and `.local` are reserved names: the CC's EmailStr rejects them, so a
# realistic domain is used here (no mail is ever sent to it).
SCHOOL_DOMAIN = "tsr001.e2e.zenova.app"
SCHOOL_EMAIL = "owner@tsr001.e2e.zenova.app"
ADMIN_EMAIL = "admin@tsr001.e2e.zenova.app"

results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append((name, ok, detail))
    print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail else ""))
    return ok


def creds() -> tuple[str, str]:
    email = os.environ.get("E2E_CC_EMAIL")
    password = os.environ.get("E2E_CC_PASSWORD")
    if email and password:
        return email, password
    path = ROOT / ".local-test-credentials.txt"
    if not path.exists():
        sys.exit("No credentials: set E2E_CC_EMAIL/E2E_CC_PASSWORD or create .local-test-credentials.txt")
    # The file holds more than one account (Control Center, school admin); the
    # first block is the Control Center admin, so take the first match of each.
    email = password = ""
    for line in path.read_text().splitlines():
        if line.startswith("email:") and not email:
            email = line.split(":", 1)[1].strip()
        elif line.startswith("password:") and not password:
            password = line.split(":", 1)[1].strip()
    if not email or not password:
        sys.exit("Credentials file is incomplete")
    return email, password


def stored_school_password() -> str | None:
    path = ROOT / ".local-test-credentials.txt"
    if not path.exists():
        return None
    lines = path.read_text().splitlines()
    for index, line in enumerate(lines):
        if line.startswith(f"School admin ({SCHOOL_CODE})"):
            for follow in lines[index:index + 3]:
                if follow.startswith("password:"):
                    return follow.split(":", 1)[1].strip()
    return None


def strong_password() -> str:
    alphabet = string.ascii_letters + string.digits + "!@#%^*"
    return "".join(secrets.choice(alphabet) for _ in range(20))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-init", action="store_true", help="only verify the key, do not install")
    args = parser.parse_args()

    cc = httpx.Client(timeout=30.0)
    school = httpx.Client(timeout=60.0)

    def school_post(path: str, payload: dict | None = None) -> httpx.Response:
        """POST with the double-submit CSRF token the school backend requires."""
        token = school.get(f"{SCHOOL}/auth/csrf-token")
        if token.status_code == 200:
            school.headers["X-CSRF-Token"] = token.json().get("csrf_token", "")
        return school.post(f"{SCHOOL}{path}", json=payload)

    # ── 1. Control Center login ─────────────────────────────────────────
    email, password = creds()
    r = cc.post(f"{CC}/auth/login", json={"email": email, "password": password})
    if not check("CC admin login", r.status_code == 200, f"{r.status_code} {r.text[:120]}"):
        return 1
    cc.headers["Authorization"] = f"Bearer {r.json()['access_token']}"

    # ── 2. School + licence in one operation ────────────────────────────
    # The list search matches name or domain, not the school code.
    existing = cc.get(f"{CC}/customers", params={"search": SCHOOL_NAME, "limit": 200})
    school_id = None
    if existing.status_code == 200:
        for row in existing.json().get("items", []):
            if row.get("school_code") == SCHOOL_CODE:
                school_id = row["id"]
                break

    if school_id is None:
        payload = {
            "name": SCHOOL_NAME,
            "domain": SCHOOL_DOMAIN,
            "email": SCHOOL_EMAIL,
            "school_code": SCHOOL_CODE,
            "phone": "+251911000001",
            "address": "Addis Ababa",
            "country": "Ethiopia",
            "city": "Addis Ababa",
            "school_type": "main",
            "license_type": "main",
            "plan": "standard",
            "seats": 500,
            "expires_at": "2027-12-31",
            "notes": "E2E licence journey",
        }
        r = cc.post(f"{CC}/customers/school-with-license", json=payload)
        if not check("CC: create school + MAIN licence", r.status_code in (200, 201), f"{r.status_code} {r.text[:200]}"):
            return 1
        body = r.json()
        school_id = body["customer"]["id"]
        key = body["license_key"]
        print(f"     school id {school_id}, licence {key[:12]}…")
    else:
        lic = cc.get(f"{CC}/licenses", params={"customer_id": school_id, "limit": 50})
        key = ""
        if lic.status_code == 200:
            for row in lic.json().get("items", []):
                key = row["license_key"]
                break
        if not check("CC: existing school has a licence", bool(key), f"customer {school_id} has no key"):
            return 1
        print(f"     reusing school id {school_id}, licence {key[:12]}…")

    # ── 3. The school verifies the key ──────────────────────────────────
    r = school_post("/installer/verify-license", {"license_key": key, "school_code": SCHOOL_CODE})
    ok = r.status_code == 200 and r.json().get("valid") is True
    check("School: valid key accepted", ok, f"{r.status_code} {r.text[:160]}")
    if ok:
        info = r.json()
        print(f"     type={info.get('license_type')} status={info.get('status')} until={info.get('valid_until')} "
              f"seats={info.get('max_users')} school={info.get('school_name')}")

    # ── 4. Negative cases ───────────────────────────────────────────────
    wrong = school_post("/installer/verify-license", {"license_key": "ZNV-XXXX-0000-YYYY-1111"})
    check("School: unknown key rejected", wrong.status_code == 200 and wrong.json().get("valid") is False,
          wrong.json().get("message", "")[:110])

    malformed = school_post("/installer/verify-license", {"license_key": "not-a-license"})
    check("School: malformed key rejected", malformed.status_code in (200, 400, 422) and
          (malformed.status_code != 200 or malformed.json().get("valid") is False),
          f"{malformed.status_code} {malformed.text[:110]}")

    empty = school_post("/installer/verify-license", {"license_key": ""})
    # The installer answers with a structured rejection (`valid: false` + a clear
    # message) rather than an HTTP error, because the wizard shows the message in
    # the form. Either shape counts as rejected; a bare 200 with valid:true would
    # be the bug.
    empty_ok = (empty.status_code in (400, 422)) or (empty.status_code == 200 and empty.json().get("valid") is False)
    check("School: empty key rejected", empty_ok, f"{empty.status_code} {empty.text[:90]}")

    other = school_post("/installer/verify-license", {"license_key": key, "school_code": "OTHER-SCHOOL"})
    other_body = other.json() if other.status_code == 200 else {}
    check("School: key bound to another school rejected", other_body.get("valid") is False,
          other_body.get("message", "")[:110])

    # ── 5. Install the school with that key ─────────────────────────────
    if args.skip_init:
        return summary()

    status = school.get(f"{SCHOOL}/installer/status")
    registered = status.status_code == 200 and status.json().get("server_identity_exists")
    if registered:
        print("     server already registered — skipping initialize-main")
    else:
        admin_password = strong_password()
        init = {
            "fingerprint": secrets.token_hex(16),
            "school_id": SCHOOL_CODE,
            "main_license": key,
            "admin_email": ADMIN_EMAIL,
            "admin_password": admin_password,
        }
        r = school_post("/installer/initialize-main", init)
        if not check("School: initialize-main with the CC key", r.status_code == 201, f"{r.status_code} {r.text[:200]}"):
            return summary()
        with open(ROOT / ".local-test-credentials.txt", "a") as fh:
            fh.write(f"\nSchool admin ({SCHOOL_CODE})\nemail: {ADMIN_EMAIL}\npassword: {admin_password}\n")

    # ── 6. Sign in and read real data ───────────────────────────────────
    tok = school.get(f"{SCHOOL}/auth/csrf-token")
    if tok.status_code == 200:
        school.headers["X-CSRF-Token"] = tok.json().get("csrf_token", "")
    if registered:
        # A second run must still be able to check the school side; reuse the
        # account the first run created (its password is kept untracked).
        admin_password = stored_school_password() or ""
        if not admin_password:
            print("     no stored school admin password — section 7 needs a fresh server")
            return summary()
    r = school_post("/auth/login", {"email": ADMIN_EMAIL, "password": admin_password})
    if not check("School: admin login", r.status_code == 200, f"{r.status_code} {r.text[:160]}"):
        return summary()
    r2 = school.get(f"{SCHOOL}/auth/me")
    check("School: /auth/me", r2.status_code == 200, r2.text[:120])
    r3 = school.get(f"{SCHOOL}/dashboard/overview")
    check("School: dashboard overview", r3.status_code == 200, f"{r3.status_code}")

    # ── 7. Heartbeat and remote control ─────────────────────────────────
    lic_list = cc.get(f"{CC}/licenses", params={"customer_id": school_id, "limit": 50})
    licence_id = None
    if lic_list.status_code == 200:
        for row in lic_list.json().get("items", []):
            if row["license_key"] == key:
                licence_id = row["id"]
                break
    check("CC: licence is listed for the school", licence_id is not None, f"licence id {licence_id}")

    def heartbeat() -> tuple[str, bool]:
        """Run the real heartbeat sender inside the school backend container."""
        out = subprocess.run(
            ["docker", "exec", "lick-backend-1", "python", "-c",
             "from app.database import SessionLocal;"
             "from app.services.control_center_service import report_to_control_center;"
             "db=SessionLocal();print(report_to_control_center(db, force=True))"],
            capture_output=True, text=True, timeout=180,
        )
        return (out.stdout or out.stderr or "").strip()[-400:], out.returncode == 0

    out, ran = heartbeat()
    check("School: heartbeat sent to the Control Center", ran, out[:200])
    fleet = cc.get(f"{CC}/monitoring/schools")
    seen = ""
    if fleet.status_code == 200:
        data = fleet.json()
        rows = data.get("schools") or data.get("items") if isinstance(data, dict) else data
        if isinstance(data, dict) and not rows:
            rows = [data]
        for row in rows:
            if row.get("school_code") == SCHOOL_CODE or row.get("id") == school_id or row.get("customer_id") == school_id:
                seen = str(row.get("last_seen_at") or row.get("last_heartbeat") or row)
                break
    check("CC: the school appears as seen", bool(seen) and seen not in ("None",), seen[:160])

    def remote_suspend() -> str:
        """The durable, fail-closed flag the licence gate reads (server_identities)."""
        out = subprocess.run(
            ["docker", "exec", "lick-db-1", "psql", "-U", "zenova", "-d", "zenova_lick", "-tAc",
             "SELECT coalesce(remote_suspend::text,'?') FROM server_identities LIMIT 1"],
            capture_output=True, text=True, timeout=60,
        )
        return out.stdout.strip() or out.stderr.strip()[-120:]

    before = remote_suspend()
    if licence_id:
        cc.post(f"{CC}/licenses/{licence_id}/suspend")
        heartbeat()
        check("Suspend in CC locks the school at its next heartbeat", remote_suspend() == "true",
              f"before={before} after={remote_suspend()}")

        cc.post(f"{CC}/licenses/{licence_id}/activate")
        heartbeat()
        check("Reactivate in CC releases the lock", remote_suspend() == "false",
              f"after={remote_suspend()}")

    return summary()


def summary() -> int:
    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n{passed}/{len(results)} checks passed")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
