"""Phase D — API contract sweep against a running ZENOVA stack.

Read-only: authenticates as one user, downloads the OpenAPI document, then calls
every parameterless GET endpoint and records the status distribution. Anything
5xx is a defect candidate; 422/404 on a route without path/query params is a
contract mismatch worth reading.

Usage:
  python scripts/qa-api-contract.py [base_url] [email] [password]

Env overrides: QA_BASE, QA_EMAIL, QA_PASSWORD.
Writes deploy/backups/qa-final/tmp/api_contract.json and prints a summary.
"""
import http.cookiejar
import json
import os
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

# Default to HTTPS: session cookies are Secure, and Python's cookie jar will not
# send Secure cookies over plain HTTP (that produced 401s on every endpoint).
BASE = (sys.argv[1] if len(sys.argv) > 1 else os.environ.get("QA_BASE", "https://localhost")).rstrip("/")
EMAIL = sys.argv[2] if len(sys.argv) > 2 else os.environ.get("QA_EMAIL", "roleadmin@zenova.app")
PASSWORD = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("QA_PASSWORD", "DryrunTest123!")

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(
    urllib.request.HTTPCookieProcessor(jar),
    urllib.request.HTTPSHandler(context=ssl._create_unverified_context()),
)


def call(path, method="GET", body=None, headers=None):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with opener.open(req, timeout=10) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001 - transport errors are results here
        return 0, f"TRANSPORT {type(e).__name__}: {e}"


# ── auth ─────────────────────────────────────────────────────────────────────
status, body = call("/api/v1/auth/csrf-token")
token = ""
try:
    token = json.loads(body).get("csrf_token", "")
except Exception:
    token = ""
status, body = call(
    "/api/v1/auth/login", "POST",
    {"email": EMAIL, "password": PASSWORD},
    {"X-CSRF-Token": token},
)
if status != 200:
    print(f"LOGIN FAILED {status}: {body[:200]}")
    sys.exit(2)
print(f"login ok as {EMAIL}")

# ── openapi ──────────────────────────────────────────────────────────────────
spec = None
spec_file = os.environ.get("QA_OPENAPI", "")
if spec_file and os.path.isfile(spec_file):
    with open(spec_file, encoding="utf-8") as f:
        spec = json.load(f)
    print(f"openapi: {spec_file}")
for p in ("" if spec else None, "/api/v1/openapi.json", "/openapi.json"):
    if spec:
        break
    if p is None:
        continue
    s, b = call(p)
    if s == 200 and b.lstrip().startswith("{"):
        try:
            spec = json.loads(b)
            print(f"openapi: {p}")
        except Exception:
            pass
if spec is None:
    print("no openapi document served")
    sys.exit(2)

paths = spec.get("paths", {})
targets = sorted(
    p for p, ops in paths.items() if "get" in ops and "{" not in p
)
print(f"parameterless GET endpoints: {len(targets)}")

results = []
for p in targets:
    s, b = call(p)
    entry = {"path": p, "status": s}
    if s >= 500:
        entry["body"] = b[:300]
    elif s in (404, 422, 405):
        try:
            entry["detail"] = str(json.loads(b).get("detail"))[:200]
        except Exception:
            entry["detail"] = b[:200]
    results.append(entry)

counts = {}
for r in results:
    counts[r["status"]] = counts.get(r["status"], 0) + 1
print("status distribution:", dict(sorted(counts.items())))

defect_5xx = [r for r in results if r["status"] >= 500]
missing = [r for r in results if r["status"] == 404]
wrong_method = [r for r in results if r["status"] == 405]
needs_params = [r for r in results if r["status"] == 422]

print(f"5xx: {len(defect_5xx)}")
for r in defect_5xx:
    print(f"  500 {r['path']} :: {r.get('body', '')[:140]}")
print(f"404: {len(missing)}")
for r in missing:
    print(f"  404 {r['path']} :: {r.get('detail', '')[:100]}")
print(f"405: {len(wrong_method)}")
for r in wrong_method:
    print(f"  405 {r['path']}")
print(f"422 (needs query params, informational): {len(needs_params)}")

out = os.path.join(os.path.dirname(__file__), "..", "deploy", "backups", "qa-final", "tmp", "api_contract.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump({"base": BASE, "email": EMAIL, "counts": counts, "results": results}, f, indent=1)
print(f"wrote {os.path.normpath(out)}")
