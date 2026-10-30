# Security and Performance Verification

OWASP-aligned static review plus executable suites. No intrusive testing, no live deployment, no
credential use.

## 1. Control matrix

| Control | State | Evidence |
|---|---|---|
| Password hashing | PASS | bcrypt via shared `get_password_hash`; `python-jose` for tokens |
| Session transport | PASS | HttpOnly cookies; login body carries no token |
| WebAuthn cookies | PASS | now HttpOnly |
| CSRF | PASS with note | `X-CSRF-Token` on mutations; 12 exempt auth paths incl. `change-password` (requires the old password) |
| JWT algorithms | PASS | one algorithm per decode attempt; `JOSEError` → 401 (ZEN-014 fixed) |
| JWT secret validation | PASS | production refuses weak/short `SECRET_KEY` |
| MFA | PASS | TOTP, bootstrap, 10 backup codes; MFA-required roles enforced |
| Rate limiting | **PARTIAL** | non-atomic RMW (ZEN-013); login/MFA share a bucket (SEC-5) |
| Authorization | PASS | central permission matrix; server-side on every call |
| Page authorization | PASS | roles derived from signed token (ZEN-008 fixed) |
| Tenant isolation | **PARTIAL** | app-layer only, no RLS (SEC-1); fixed leaks regression-tested |
| Public registration | **OPEN** | arbitrary `school_id`, no invite/verification (ZEN-006) |
| NFC public lookup | **PARTIAL** | 60/min; discloses registration/school (ZEN-020) |
| Heartbeat auth | **PARTIAL** | strong when configured; legacy + future-timestamp holes (ZEN-037/038); replay (VER-002) |
| Restore/view-only network rule | PASS | wired into authenticated path (ZEN-007 fixed) |
| Security headers | PASS (school/org), **GAP (CC)** | CSP present in `nginx.conf`/`nginx-org.conf`; missing in `nginx.cc.conf` (INF-2) |
| CORS | PASS | localhost defaults, env-driven |
| 500 sanitisation | PASS | no stack traces to clients |
| Dependency advisories | **OPEN** | no pip-audit/npm audit in CI (SEC-2); `python-jose` has no fully clean release (documented) |
| Secret scanning | **OPEN** | no gitleaks/trufflehog step (SEC-2) |
| License crypto binaries | INFO | `coreval.so/.exp/.dll` unauditable (SEC-6) |

## 2. New security-relevant findings

- **VER-001 (P2): FIXED in this task.** Bulk import no longer accepts tenant/audit fields from the body,
  and a `user_id` is honoured only for an active, non-superuser, STUDENT-role account in the same school
  that is not already linked. 27 regression tests cover it.
- **VER-002 (P3): OPEN.** Heartbeat replay within the freshness window.
- No P0, no demonstrated authentication bypass, no injection path.

## 3. Performance posture (static only — no measurement performed)

| Aspect | Observation |
|---|---|
| List pagination | server caps `page_size` at 200; several endpoints still return plain arrays |
| Client caching | TanStack Query, `staleTime` 30 s, 1 retry — reduces duplicate fetches |
| N+1 queries | individual services use `joinedload` in places; no systematic audit or query-count test |
| Licence verification | cached in Redis 1800 s; first call can take ~6-10 s (cloud fallback) |
| Background work | sync-worker/backup-worker containers; `sync-worker` has no engine to run |
| Bundle/build | Next 16.2.9 App Router; 244 pages; production build not executed this session |
| Load/concurrency | **NOT EXECUTED** — no k6/locust run, no latency claims |

## 4. Infrastructure findings

INF-1/REL-2 (DHCP IP drift → nginx 502), INF-2 (CC CSP), INF-3 (legacy `school-erp/` tree), INF-4
(no post-`docker load` image-ID check in `deploy.sh`), INF-5 (no centralized monitoring), REL-3
(manual `.next/static` copy), REL-4 (Redis restart clears cache) — all remain as previously classified.
REL-1 is fixed: both compose stacks use a 60 s backend `start_period`.

## 5. Security conclusion

The system is materially hardened compared with the June–August reports: the historical P0/P1 set is
fixed, route shadowing is gone, token decoding is pinned, and the control channel fails closed in
production. After this task's fixes the remaining risk is concentrated in three places: **heartbeat replay**
(VER-002), **public registration and NFC disclosure** (ZEN-006/020), and **the absence of database-level
tenant defence** (SEC-1). None of them is an unauthenticated takeover.
