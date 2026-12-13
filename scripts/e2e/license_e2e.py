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
import base64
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

    if not licence_id:
        return summary()

    # ── 8. Licence scenarios on the live school ─────────────────────────
    # These change the school's own licence row, so every one of them records
    # the original values and puts them back before the next scenario runs.

    sql_errors: list[str] = []

    def psql(sql: str) -> str:
        out = subprocess.run(
            ["docker", "exec", "lick-db-1", "psql", "-U", "zenova", "-d", "zenova_lick", "-tAc", sql],
            capture_output=True, text=True, timeout=60,
        )
        # A silently failed UPDATE made two scenarios look like product bugs in
        # the first run (psql's status enum is UPPERCASE), so errors are kept.
        if out.returncode != 0 or out.stderr.strip():
            sql_errors.append(out.stderr.strip() or out.stdout.strip()[-200:])
        return out.stdout.strip() or out.stderr.strip()[-200:]

    def school_py(code: str) -> str:
        """Run a snippet inside the school backend container."""
        out = subprocess.run(
            ["docker", "exec", "lick-backend-1", "python", "-c", code],
            capture_output=True, text=True, timeout=180,
        )
        return (out.stdout or out.stderr or "").strip()

    def validate_now() -> dict:
        """Run the real startup validator (cache dropped first) and return its answer."""
        code = (
            "import json\n"
            "from app.database import SessionLocal\n"
            "from app.services.license_crypto import invalidate_license_cache, validate_license_at_startup\n"
            "invalidate_license_cache()\n"
            "db = SessionLocal()\n"
            "print('RESULT=' + json.dumps(validate_license_at_startup(db)))\n"
        )
        out = school_py(code)
        for line in out.splitlines():
            if line.startswith("RESULT="):
                return json.loads(line[len("RESULT="):])
        return {"error": out[-400:]}

    def clear_cache() -> None:
        school_py("from app.services.license_crypto import invalidate_license_cache as f; f()")

    where = f"key = '{key}'"
    original = psql(
        "SELECT coalesce(valid_until::text,''), coalesce(max_users::text,''), "
        "coalesce(hardware_id,''), coalesce(status::text,''), "
        "coalesce(last_online_validation::text,'') "
        f"FROM licenses WHERE {where}"
    )
    orig_until, orig_seats, orig_hw, orig_status, orig_seen = (original.split("|") + [""] * 5)[:5]

    # One-time upgrade step for the stable fingerprint: the authority pinned the
    # old 8-component hash, which changes on every reboot. Clearing it lets the
    # school bind the stable fingerprint (see docs/LICENSE_FIXES.md #7).
    subprocess.run(
        ["docker", "exec", "zenova-license-server", "python", "-c",
         "from app.database import SessionLocal\n"
         "from app.models.models import SchoolLicense\n"
         "db = SessionLocal()\n"
         f"for row in db.query(SchoolLicense).filter(SchoolLicense.key == '{key}').all():\n"
         "    row.machine_fingerprint = None\n"
         "db.commit()\nprint('rebind-ok')"],
        capture_output=True, text=True, timeout=120,
    )

    def licensed_nfc() -> httpx.Response:
        """One licensed-feature call: NFC validation is gated by the licence."""
        return school_post("/nfc/validate", {"card_uid": "04A1B2C3D4E5"})

    # 8a. Expired → view only. The expiry is set at the authority as well as
    # locally, so this is a real expiry and not a local edit that a renewal in
    # the Control Center would immediately undo.
    # The licence server refuses a renewal to a past date on purpose, so the
    # expiry is applied to its own row (test setup, like moving a calendar).
    expired_authority = subprocess.run(
        ["docker", "exec", "zenova-license-server", "python", "-c",
         "from datetime import datetime\n"
         "from app.database import SessionLocal\n"
         "from app.models.models import SchoolLicense\n"
         "db = SessionLocal()\n"
         f"row = db.query(SchoolLicense).filter(SchoolLicense.key == '{key}').first()\n"
         "row.valid_until = datetime(2020, 1, 1)\n"
         "row.status = 'EXPIRED'\n"
         "db.commit()\nprint('authority-expiry-ok')"],
        capture_output=True, text=True, timeout=120,
    )
    check("Authority: the licence is expired for this scenario",
          "authority-expiry-ok" in (expired_authority.stdout or ""),
          ((expired_authority.stderr or "") or (expired_authority.stdout or ""))[-150:])
    cc.post(f"{CC}/licenses/{licence_id}/renew", json={"expires_at": "2020-01-01T00:00:00Z"})
    psql(f"UPDATE licenses SET valid_until = now() - interval '1 day', status = 'ACTIVE' WHERE {where}")
    clear_cache()
    st = school.get(f"{SCHOOL}/licenses/status/current")
    body = st.json() if st.status_code == 200 else {}
    check("Expired: status endpoint reports is_expired", body.get("is_expired") is True,
          f"{st.status_code} {st.text[:120]}")
    reads = school.get(f"{SCHOOL}/dashboard/overview")
    check("Expired: reads still work (view only)", reads.status_code == 200, f"{reads.status_code}")
    gate = validate_now()
    check("Expired: licensed features are locked",
          gate.get("valid") is False and gate.get("restrict_nfc") is True,
          str(gate.get("message") or gate)[:140])
    clear_cache()
    nfc_resp = licensed_nfc()
    check("Expired: the NFC endpoint answers 403", nfc_resp.status_code == 403,
          f"{nfc_resp.status_code} {nfc_resp.text[:110]}")

    # 8b. Renewal in the Control Center reaches the school.
    renew = cc.post(f"{CC}/licenses/{licence_id}/renew", json={"expires_at": "2028-12-31T00:00:00Z"})
    check("CC: renew the expired licence", renew.status_code == 200, f"{renew.status_code} {renew.text[:120]}")
    gate = validate_now()
    renewed_until = psql(f"SELECT valid_until::text FROM licenses WHERE {where}")
    check("Renewed: the school adopts the new expiry",
          gate.get("valid") is True and renewed_until.startswith("2028"),
          f"local expiry={renewed_until} message={str(gate.get('message'))[:90]}")
    clear_cache()
    nfc_resp = licensed_nfc()
    check("Renewed: licensed features work again", nfc_resp.status_code == 200,
          f"{nfc_resp.status_code} {nfc_resp.text[:110]}")

    # 8c. Offline grace period (the network is the only thing stubbed out here).
    psql(f"UPDATE licenses SET offline_grace_start = now() - interval '1 day', "
         f"last_online_validation = now() - interval '2 hours' WHERE {where}")
    grace = school_py(
        "import json\n"
        "from app.database import SessionLocal\n"
        "from app.services import license_crypto as lc\n"
        "lc._can_reach_license_server = lambda: False\n"
        "db = SessionLocal()\n"
        "print('RESULT=' + json.dumps(lc.validate_license_at_startup(db)))\n"
    )
    grace_result = {}
    for line in grace.splitlines():
        if line.startswith("RESULT="):
            grace_result = json.loads(line[len("RESULT="):])
    grace_message = (grace_result.get("message") or "").lower()
    check("Grace: the school keeps working while the authority is down",
          grace_result.get("valid") is True and ("grace" in grace_message or "offline" in grace_message),
          str(grace_result.get("message") or grace)[:140])

    psql(f"UPDATE licenses SET offline_grace_start = now() - interval '40 days', "
         f"runtime_environment = 'docker' WHERE {where}")
    expired_grace = school_py(
        "import json\n"
        "from app.database import SessionLocal\n"
        "from app.services import license_crypto as lc\n"
        "lc._can_reach_license_server = lambda: False\n"
        "db = SessionLocal()\n"
        "print('RESULT=' + json.dumps(lc.validate_license_at_startup(db)))\n"
    )
    expired_result = {}
    for line in expired_grace.splitlines():
        if line.startswith("RESULT="):
            expired_result = json.loads(line[len("RESULT="):])
    check("Grace: past the limit the licence stops",
          expired_result.get("valid") is False and "grace" in (expired_result.get("message") or "").lower(),
          str(expired_result.get("message") or expired_grace)[:140])
    psql(f"UPDATE licenses SET offline_grace_start = NULL WHERE {where}")

    # 8d. A tampered key or licence file never verifies.
    tampered_key = key[:-1] + ("0" if key[-1] != "0" else "1")
    tampered = school_post("/installer/verify-license", {"license_key": tampered_key, "school_code": SCHOOL_CODE})
    tampered_body = tampered.json() if tampered.status_code == 200 else {}
    check("Tampered: a changed licence key is rejected", tampered_body.get("valid") is False,
          str(tampered_body.get("message"))[:110])

    # A licence file forged with a key that is not ZENOVA's (the school image
    # holds only the public key, so this is exactly what an attacker can do).
    tampered_file = school_py(
        "import base64, json\n"
        "from cryptography.hazmat.primitives import hashes, serialization\n"
        "from cryptography.hazmat.primitives.asymmetric import padding, rsa\n"
        "from app.services.license_crypto import verify_license_file\n"
        "k = rsa.generate_private_key(public_exponent=65537, key_size=2048)\n"
        "p = {'version': 2, 'school_id': 'school-1', 'school_name': 'Forger', "
        "'machine_fingerprint': '*', 'valid_until': '3099-01-01T00:00:00', "
        "'created_at': '2026-01-01T00:00:00'}\n"
        "sig = k.sign(json.dumps(p, separators=(',', ':')).encode(), "
        "padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=32), hashes.SHA256())\n"
        "forged = base64.b64encode(json.dumps({'payload': p, 'signature': "
        "base64.b64encode(sig).decode()}, separators=(',', ':')).encode()).decode()\n"
        "print('RESULT=' + str(verify_license_file(forged)))\n"
    )
    check("Tampered: a .lic signed by another key is rejected", "RESULT=None" in tampered_file,
          tampered_file[-140:])

    # 8e. A rolled-back clock does not extend the licence.
    psql(f"UPDATE licenses SET last_online_validation = now() + interval '3 days' WHERE {where}")
    rolled = validate_now()
    check("Clock: a clock set back is detected",
          rolled.get("valid") is False and "clock" in (rolled.get("message") or "").lower(),
          str(rolled.get("message") or rolled)[:140])
    psql(f"UPDATE licenses SET last_online_validation = now() WHERE {where}")

    # 8f. A cloned disk is detected through the hardware binding.
    cloned_hw = base64.b64encode(
        json.dumps({"machine_id": "e2e-cloned-machine"}).encode()
    ).decode()
    psql(f"UPDATE licenses SET hardware_id = '{cloned_hw}', status = 'ACTIVE' WHERE {where}")
    cloned = validate_now()
    check("Clone: different hardware locks the licence",
          cloned.get("valid") is False and "hardware changed" in (cloned.get("message") or "").lower(),
          str(cloned.get("message") or cloned)[:160])
    requests_made = psql(
        "SELECT count(*) FROM device_change_requests WHERE license_id = "
        f"(SELECT id FROM licenses WHERE {where})"
    )
    check("Clone: a device change request is filed", requests_made not in ("0", "", "None"),
          f"rows={requests_made}")
    psql(f"UPDATE licenses SET hardware_id = '{orig_hw}', status = '{orig_status or 'ACTIVE'}', "
         f"last_online_validation = now() WHERE {where}")
    psql("DELETE FROM device_change_requests WHERE license_id = "
         f"(SELECT id FROM licenses WHERE {where})")

    # 8g. The seat count stops one more account.
    used = psql("SELECT count(*) FROM users WHERE is_active AND deleted_at IS NULL")
    try:
        used_count = int(used)
    except ValueError:
        used_count = 0
    psql(f"UPDATE licenses SET max_users = {used_count} WHERE {where}")
    probe_email = f"seat.probe.{secrets.token_hex(3)}@{SCHOOL_DOMAIN}"
    probe = school_post("/staff", {
        "full_name": "Seat Limit Probe",
        "email": probe_email,
        "phone": "+251911000009",
        "role_name": "REGISTRAR",
    })
    check("Seats: a full licence refuses one more account",
          probe.status_code == 409 and "seat limit" in probe.text.lower(),
          f"{probe.status_code} {probe.text[:140]}")
    check("Seats: the probe account was not created",
          psql(f"SELECT count(*) FROM users WHERE email = '{probe_email}'") == "0")
    psql(f"UPDATE licenses SET max_users = {orig_seats or 'NULL'} WHERE {where}")

    # 8h. Everything restored: the school is licensed and working again.
    psql(f"UPDATE licenses SET status = 'ACTIVE', offline_grace_start = NULL WHERE {where}")
    final = validate_now()
    check("Restored: the licence is valid at the end of the run", final.get("valid") is True,
          str(final.get("message") or final)[:140])
    check("Every SQL statement applied", not sql_errors, str(sql_errors)[:200])

    return summary()


def summary() -> int:
    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n{passed}/{len(results)} checks passed")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
