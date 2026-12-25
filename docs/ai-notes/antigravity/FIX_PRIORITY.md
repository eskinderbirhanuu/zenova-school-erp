# ZENOVA Antigravity — Fix Priority Plan

**Lane:** Antigravity (read-only auditor)
**Principle:** Fix by severity (likelihood × impact for a school holding children's data
and payments), then by exploitability, then by effort.

## Tier 1 — Fix First (Critical / High, exploitable, customer data at risk)

| Priority | Finding (summary) | Why first | Effort | Lane |
|---|---|---|---|---|
| T1-1 | Login rate limit shared across /auth/login and /auth/mfa/login — all logins share one bucket per IP | Enables credential stuffing / account lockout DoS | Low | Backend |
| T1-2 | Token blacklist called on token creation — fresh tokens immediately invalidated | Users cannot complete authentication (breaks login) | Low | Backend |
| T1-3 | Cross-tenant (IDOR/BOLA) — any authenticated user can view/edit any record by ID | School A user reads/writes School B data | Medium | Backend |
| T1-4 | No resource ownership checks beyond school_id — role-based but not object-scoped | Teacher can edit another teacher's students | Medium | Backend |
| T1-5 | SYNC_SECRET placeholder in example/env files — heartbeat + sync HMAC worthless | Forge heartbeats, inject control directives | Low | Deploy |
| T1-6 | Backup download path traversal guarded by SAFE_FILENAME — verify no bypass | Arbitrary file read via backup download | Low | Backend |
| T1-7 | Two permission systems (require_role vs PermissionChecker) not unified | Inconsistent authz, easy to miss a check | Medium | Backend |
| T1-8 | Cookie flags: Secure=false in development, SameSite=lax | CSRF / session hijacking via network interception | Low | Backend |

## Tier 2 — Fix Next (High / Medium, exploitable but lower immediate impact)

| Priority | Finding (summary) | Why next | Effort | Lane |
|---|---|---|---|---|
| T2-1 | No MFA/2FA for financial or super-admin access | Privilege compromise → full school data + money | Medium | Backend |
| T2-2 | No SSO/OAuth integration | Credential reuse risk | Medium | Backend |
| T2-3 | No device/IP binding on JWT sessions | Session theft usable from anywhere | Medium | Backend |
| T2-4 | CSP allows `unsafe-eval` (dev) / `unsafe-inline` | XSS via inline script injection | Low | Frontend |
| T2-5 | Wildcard CORS overrides strict config | Cross-origin attack surface | Low | Backend |
| T2-6 | 54+ models missing `deleted_at` — hard delete possible | Data loss, no audit trail for deleted records | High | Backend |
| T2-7 | Incomplete audit log parameters (missing old_data/new_data/ip/user_agent) | Non-repudiation gap for financial mutations | Medium | Backend |
| T2-8 | `wallet_balance` stored as column, not computed from transactions | Balance drift, financial inconsistency | Medium | Backend |
| T2-9 | Invoice `paid_amount` not auto-synced with payments | Over/under-payment not detected | Medium | Backend |

## Tier 3 — Fix Later (Medium / Low, good hygiene)

| Priority | Finding (summary) | Why later | Effort | Lane |
|---|---|---|---|---|
| T3-1 | No PII encryption at rest | Data breach impact | High | Backend |
| T3-2 | No database-level Row-Level Security | Defense-in-depth for tenancy | High | Backend |
| T3-3 | No HSTS in production (needs HTTPS) | SSL stripping | Low | Deploy |
| T3-4 | Verbose error messages / stack traces in dev | Information disclosure | Low | Backend |
| T3-5 | No automated PII purging for soft-deleted records | GDPR/privacy compliance | Medium | Backend |
| T3-6 | WebSocket not implemented (30s polling instead) | Performance, not security | Medium | Backend |
| T3-7 | No CI/CD pipeline | Deployment risk | High | DevOps |
| T3-8 | No monitoring (Prometheus + Grafana) | Detection gap | Medium | DevOps |

## Tier 4 — Report Only (License / Control Center — Freebuff lane)

| Priority | Finding (summary) | Disposition |
|---|---|---|
| T4-1 | License signature verification algorithm + key source | Report only |
| T4-2 | Heartbeat/apply_remote_control authentication (HMAC/shared secret strength) | Report only |
| T4-3 | Can a school forge a heartbeat or suspend another school | Report only |
| T4-4 | License state cached or tamperable | Report only |
| T4-5 | Does school side hold ONLY the public key | Report only |
| T4-6 | Control Center staff routes protected (and MFA) | Report only |

## Verification Method

Each fix is verified by re-running `security-tests/role_endpoint_matrix.py` against the
local stack and confirming:
1. Previously ALLOWED-but-should-be-DENIED endpoints now return 401/403
2. Previously DENIED-but-should-be-ALLOWED endpoints still work for authorized roles
3. Cross-tenant spot checks return 403/404 (not 200)
4. Rate limiting triggers after small number of attempts (not DoS)
