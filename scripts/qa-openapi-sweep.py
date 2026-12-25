"""Sweep every parameterless GET route of a running ZENOVA stack.

The deployed backend disables /openapi.json, so dump the schema inside the
container first:

    docker exec deploy-backend-1 python -c "
        import json; from app.main import app
        open('/tmp/openapi-export.json','w').write(json.dumps(app.openapi()))"
    docker cp deploy-backend-1:/tmp/openapi-export.json ./openapi-export.json

Usage:
    python scripts/qa-openapi-sweep.py [spec.json] [base_url] [email] [password]

Read-only: it only issues GET requests. Any 5xx is a real defect and makes the
script exit 1; 4xx codes are grouped and printed (permission or missing data),
because those are expected for role-gated routes.
"""
import http.cookiejar
import json
import os
import ssl
import sys
import urllib.error
import urllib.request

SPEC = sys.argv[1] if len(sys.argv) > 1 else "openapi-export.json"
BASE = (sys.argv[2] if len(sys.argv) > 2 else os.environ.get("QA_BASE", "https://localhost")).rstrip("/")
EMAIL = sys.argv[3] if len(sys.argv) > 3 else os.environ.get("QA_EMAIL", "roleadmin@zenova.app")
PASSWORD = sys.argv[4] if len(sys.argv) > 4 else os.environ.get("QA_PASSWORD", "DryrunTest123!")

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(
    urllib.request.HTTPCookieProcessor(jar),
    urllib.request.HTTPSHandler(context=ssl._create_unverified_context()),
)


def call(path, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    csrf = next((c.value for c in jar if c.name == "csrf_token"), "")
    if csrf:
        req.add_header("X-CSRF-Token", csrf)
    try:
        with opener.open(req, timeout=60) as resp:
            return resp.status, resp.read(2000)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(500)
    except Exception as exc:  # noqa: BLE001
        return 0, str(exc).encode()


status, body = call("/api/v1/auth/login", "POST", {"email": EMAIL, "password": PASSWORD})
if status != 200:
    print(f"LOGIN FAILED {status}: {body[:200]}")
    sys.exit(1)
print(f"login ok as {EMAIL}")
call("/api/v1/auth/csrf-token")

spec = json.load(open(SPEC, encoding="utf-8"))
targets = []
for path, ops in spec["paths"].items():
    if "{" in path or "get" not in ops:
        continue
    if path.rstrip("/").endswith(("/auth/login", "/auth/refresh", "/auth/logout")):
        continue
    targets.append(path)

counts: dict[int, int] = {}
failures: list[tuple[str, int, str]] = []
others: list[tuple[str, int]] = []
for path in sorted(targets):
    code, text = call(path)
    counts[code] = counts.get(code, 0) + 1
    if code >= 500 or code == 0:
        failures.append((path, code, text.decode("utf-8", "replace")[:160]))
    elif code >= 400:
        others.append((path, code))

print(f"\n{len(targets)} parameterless GET routes swept")
for code in sorted(counts):
    print(f"  {code or 'network'}: {counts[code]}")

if others and os.environ.get("QA_SHOW_4XX", "1") == "1":
    print("\nNon-2xx responses (role gate, missing param or missing data):")
    for path, code in others:
        print(f"  {code} {path}")

if failures:
    print("\nDEFECTS (5xx / network):")
    for path, code, text in failures:
        print(f"  {code} {path} -> {text}")
    sys.exit(1)
print("\nNo 5xx responses.")
