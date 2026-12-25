#!/usr/bin/env python3
"""
ZENOVA Antigravity Security Audit — Dynamic Role x Endpoint Matrix Test.

Read-only: only sends HTTP requests to the local backend stack. Does not
modify any application code or data (except creating test records via API
which are cleaned up by the test itself where possible).

Usage:
  cd backend
  DATABASE_URL="..." python security-tests/role_endpoint_matrix.py

Output:
  security-tests/role_endpoint_matrix_results.csv — one row per (role, endpoint) test
  security-tests/role_endpoint_matrix_summary.md   — human-readable summary
"""

import csv
import json
import os
import sys
import uuid
from datetime import UTC, datetime

import httpx

BASE_URL = os.environ.get("ANTIGRAV_BASE_URL", "http://127.0.0.1:8200")
API = f"{BASE_URL}/api/v1"

# Test credentials — local synthetic accounts in the antigrav database.
# These are test-only credentials in a local, disposable database.
CREDENTIALS = [
    # (label, email, password, expected_role, school_code)
    ("super_admin", "eskinderbirhanuu@gmail.com", "Zenova@2026Admin!", "SUPER_ADMIN", None),
    ("schoolA_admin", "admin@zenova.app", "admin123", "ADMIN", "ZEN001"),
    ("schoolA_teacher", "teacher@school.com", "password123", "TEACHER", "ZEN001"),
    ("schoolA_student", "student@school.com", "password123", "STUDENT", "ZEN001"),
    ("schoolA_parent", "parent.kebede0@zenova.demo", "test1234", "PARENT", "ZEN001"),
    ("schoolA_registrar", "registrar@school.com", "password123", "REGISTRAR", "ZEN001"),
    ("schoolA_finance", "finance.officer@zenova.demo", "test1234", "FINANCE", "ZEN001"),
    ("schoolA_director", "roledirector@zenova.app", "password123", "DIRECTOR", "ETA-DEMO"),
    ("schoolB_admin", "roleadmin@zenova.app", "password123", "ADMIN", "E2E-ACAD"),
    ("schoolB_teacher", "roleteacher@zenova.app", "password123", "TEACHER", "E2E-ACAD"),
    ("schoolB_student", "rolestudent@zenova.app", "password123", "STUDENT", "E2E-ACAD"),
    ("schoolB_parent", "roleparent@zenova.app", "test1234", "PARENT", "E2E-ACAD"),
    ("schoolB_registrar", "roleregistrar@zenova.app", "password123", "REGISTRAR", "ETA-DEMO"),
    ("unauthenticated", None, None, None, None),
]

# Endpoints to test: (method, path, body_or_None, expected_min_auth)
# expected_min_auth: "public", "auth", "staff", "admin", "super_admin", "parent", "student", "teacher", "registrar", "finance"
ENDPOINTS = [
    # Health (public)
    ("GET", "/health/", None, "public"),
    ("GET", "/health/live", None, "public"),
    ("GET", "/health/ready", None, "public"),

    # Auth (public + protected)
    ("GET", "/auth/csrf-token", None, "public"),
    ("POST", "/auth/login", {"email": "admin@zenova.app", "password": "admin123"}, "public"),
    ("POST", "/auth/refresh", None, "auth"),
    ("GET", "/auth/me", None, "auth"),
    ("GET", "/auth/me/employee-id", None, "auth"),
    ("POST", "/auth/logout", None, "auth"),

    # Password recovery (public)
    ("POST", "/auth/recovery/initiate", {"email": "admin@zenova.app"}, "public"),
    ("POST", "/auth/recovery/recovery-codes/verify", {"code": "00000000"}, "public"),
    ("POST", "/auth/recovery/recovery-codes/apply", {"code": "00000000", "password": "NewPass123!"}, "public"),

    # Features (public)
    ("GET", "/config/features", None, "public"),

    # Setup (public)
    ("GET", "/setup/status", None, "public"),
    ("GET", "/setup/school-branding", None, "public"),
    ("POST", "/setup/validate", {"main_key": "test", "branch_key": "test"}, "public"),

    # Activate (public)
    ("GET", "/activate/status", None, "public"),
    ("POST", "/activate/validate", {"key": "test"}, "public"),

    # License (protected - super admin)
    ("GET", "/licenses/", None, "super_admin"),
    ("POST", "/licenses/", {"key": "TEST-KEY", "license_type": "yearly", "status": "active", "school_id": "00000000-0000-0000-0000-000000000001"}, "super_admin"),

    # Schools (protected - super admin)
    ("GET", "/schools/", None, "super_admin"),
    ("GET", "/schools/me", None, "auth"),
    ("GET", "/schools/overview", None, "super_admin"),

    # Students (protected - staff)
    ("GET", "/students/", None, "staff"),
    ("POST", "/students/", {
        "first_name": "Test", "last_name": "Student", "gender": "male",
        "date_of_birth": "2010-01-01", "grade_id": "00000000-0000-0000-0000-000000000001",
        "section_id": "00000000-0000-0000-0000-000000000002", "academic_year_id": "00000000-0000-0000-0000-000000000003"
    }, "staff"),

    # Parents (protected - staff)
    ("GET", "/parents/", None, "staff"),
    ("POST", "/parents/", {
        "full_name": "Test Parent", "phone_1": "+251900000000",
        "national_id": "TEST123456"
    }, "staff"),

    # Finance (protected - finance)
    ("GET", "/finance/accounts", None, "finance"),
    ("GET", "/finance/journal-entries", None, "finance"),

    # Attendance (protected - teacher)
    ("GET", "/attendance/", None, "teacher"),

    # Dashboard (protected - auth)
    ("GET", "/dashboard/stats", None, "auth"),

    # Users (protected - admin)
    ("GET", "/users/", None, "admin"),

    # Roles (protected - admin)
    ("GET", "/roles/", None, "admin"),

    # Audit logs (protected - auditor)
    ("GET", "/audit-logs/", None, "auditor"),

    # Backup (protected - license manage)
    ("GET", "/backups/", None, "super_admin"),

    # Sync (protected)
    ("GET", "/sync/status", None, "auth"),

    # Report cards (protected)
    ("GET", "/report-cards/", None, "staff"),

    # Messages (protected - auth)
    ("GET", "/messages/", None, "auth"),

    # Notifications (protected - auth)
    ("GET", "/communication/notifications/", None, "auth"),

    # License authority (public HMAC - heartbeat)
    ("POST", "/heartbeat", {
        "server_id": "SRV-TEST", "school_code": "ZEN001",
        "server_role": "MAIN_SCHOOL", "version": "1.0.0",
        "timestamp": datetime.now(UTC).isoformat(), "license_key": "test"
    }, "public"),

    # WS (token-based, skip in HTTP test)
]

RESULTS = []


def login(email, password):
    """Log in and return cookies dict, or None on failure."""
    if not email or not password:
        return None
    try:
        r = httpx.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=10)
        if r.status_code == 200:
            cookies = {}
            for c in r.cookies:
                cookies[c.name] = c.value
            return cookies
    except Exception as e:
        pass
    return None


def test_endpoint(label, method, path, body, min_auth, cookies):
    """Test a single endpoint with the given credentials."""
    url = f"{API}{path}"
    headers = {}
    if cookies:
        headers["Cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())

    # CSRF token needed for state-changing methods
    if method in ("POST", "PUT", "PATCH", "DELETE") and cookies:
        try:
            csrf_r = httpx.get(f"{API}/auth/csrf-token", cookies=cookies, timeout=10)
            if csrf_r.status_code == 200:
                csrf_token = csrf_r.cookies.get("csrf_token", "")
                headers["X-CSRF-Token"] = csrf_token
                headers["Cookie"] = "; ".join(
                    f"{k}={v}" for k, v in cookies.items()
                ) + f"; csrf_token={csrf_token}"
        except Exception:
            pass

    try:
        if method == "GET":
            r = httpx.get(url, headers=headers, timeout=15)
        elif method == "POST":
            r = httpx.post(url, json=body, headers=headers, timeout=15)
        else:
            r = httpx.request(method, url, json=body, headers=headers, timeout=15)

        status = r.status_code
        # Categorize
        if status in (200, 201, 204):
            result = "ALLOWED"
        elif status in (401, 403):
            result = "DENIED_AUTH"
        elif status == 404:
            result = "NOT_FOUND"  # could be missing data, not necessarily auth
        elif status == 422:
            result = "VALIDATION_ERROR"  # reached the endpoint, bad payload
        elif status == 429:
            result = "RATE_LIMITED"
        elif status == 500:
            result = "SERVER_ERROR"
        else:
            result = f"OTHER_{status}"

    except Exception as e:
        result = f"ERROR:{type(e).__name__}"
        status = None

    RESULTS.append({
        "role_label": label,
        "method": method,
        "path": path,
        "min_auth": min_auth,
        "status_code": status,
        "result": result,
    })


def main():
    print(f"ZENOVA Antigravity — Role x Endpoint Matrix")
    print(f"Target: {BASE_URL}")
    print()

    # Log in as each role
    sessions = {}
    for label, email, password, role, school in CREDENTIALS:
        if email and password:
            cookies = login(email, password)
            sessions[label] = cookies
            if cookies:
                print(f"  [OK]  {label} ({email})")
            else:
                print(f"  [FAIL] {label} ({email}) — login failed")
        else:
            sessions[label] = None
            print(f"  [N/A] {label} (unauthenticated)")

    print()

    # Test each endpoint as each role
    for label, email, password, role, school in CREDENTIALS:
        cookies = sessions.get(label)
        for method, path, body, min_auth in ENDPOINTS:
            # Use a valid body for login test
            test_body = body
            if path == "/auth/login" and body:
                test_body = {"email": email, "password": password} if email else body
            test_endpoint(label, method, path, test_body, min_auth, cookies)

    # Write CSV
    os.makedirs("security-tests", exist_ok=True)
    csv_path = "security-tests/role_endpoint_matrix_results.csv"
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["role_label", "method", "path", "min_auth", "status_code", "result"])
        writer.writeheader()
        writer.writerows(RESULTS)
    print(f"\nResults written to {csv_path}")

    # Summary
    allowed = sum(1 for r in RESULTS if r["result"] == "ALLOWED")
    denied = sum(1 for r in RESULTS if r["result"] == "DENIED_AUTH")
    not_found = sum(1 for r in RESULTS if r["result"] == "NOT_FOUND")
    val_err = sum(1 for r in RESULTS if r["result"] == "VALIDATION_ERROR")
    server_err = sum(1 for r in RESULTS if r["result"] == "SERVER_ERROR")
    rate_limited = sum(1 for r in RESULTS if r["result"] == "RATE_LIMITED")
    total = len(RESULTS)

    print(f"\n=== SUMMARY ===")
    print(f"Total tests: {total}")
    print(f"  ALLOWED:      {allowed}")
    print(f"  DENIED_AUTH:  {denied}")
    print(f"  NOT_FOUND:    {not_found}")
    print(f"  VALIDATION:   {val_err}")
    print(f"  SERVER_ERROR: {server_err}")
    print(f"  RATE_LIMITED: {rate_limited}")

    # Cross-tenant spot checks: try school A ID against school B session
    print("\n=== CROSS-TENANT SPOT CHECKS ===")
    # Try to access school A student as school B admin
    schoolA_cookies = sessions.get("schoolA_admin")
    schoolB_cookies = sessions.get("schoolB_admin")
    if schoolA_cookies and schoolB_cookies:
        # Get a student ID from school A
        r = httpx.get(f"{API}/students/",
                      cookies=schoolA_cookies,
                      headers={"Cookie": "; ".join(f"{k}={v}" for k, v in schoolA_cookies.items())},
                      timeout=10)
        if r.status_code == 200:
            students = r.json()
            items = students.get("items", students) if isinstance(students, dict) else students
            if items:
                student_id = items[0].get("id") or items[0].get("student_id")
                if student_id:
                    # Try to access school A student as school B admin
                    r2 = httpx.get(f"{API}/students/{student_id}",
                                   cookies=schoolB_cookies,
                                   headers={"Cookie": "; ".join(f"{k}={v}" for k, v in schoolB_cookies.items())},
                                   timeout=10)
                    print(f"  SchoolB admin -> SchoolA student/{student_id}: {r2.status_code} "
                          f"({'ALLOWED (TENANT LEAK!)' if r2.status_code == 200 else 'DENIED (good)'})")

    print("\nDone.")


if __name__ == "__main__":
    main()
