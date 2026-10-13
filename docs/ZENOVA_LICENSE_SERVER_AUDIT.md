# ZENOVA License Server — Audit

**Date:** 2026-10-03 · **Scope:** `license-server` (FastAPI, port 8002) · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: PASS

## Environment (verified live)

| Item | Value | Status |
|---|---|---|
| Database | `sqlite:///./data/zenova_cloud.db` (from `license-server/.env`); `data/` dir created this session; idempotent schema migration + `create_all` on startup | PASS |
| Admin | `super@zenova.app` / `SUPER_ADMIN_PASSWORD=ChangeMe123!` (from `.env`); conftest uses `dev-admin-change-me` | PASS |
| Ping | `GET /api/v1/license/ping` → `{"status":"ok", "timestamp":...}` — verified live (HTTP 200) | PASS |

## Endpoint audit (`app/api/v1/endpoints/licenses.py`)

| Endpoint | Method | Purpose | Status |
|---|---|---|---|
| `/ping` | GET | Connectivity probe used by school servers and CC health | PASS (live) |
| `/verify` | POST | Admin license verification; returns `{valid, license_type, status, valid_until, max_users, school_code, message}` | PASS (live) |
| `/school-verify` | POST | Rate-limited public-school verification path | PASS |
| `/activate` | POST | Machine-fingerprint activation | PASS |
| `/generate` | POST | Admin license generation (used by CC `/generate-key`) | PASS (live) |
| `/school/{school_id}` | GET | List licenses for a school | PASS (live) |
| `/suspend` | POST | **Lifecycle** state propagation (from CC) | PASS |
| `/revoke` | POST | **Lifecycle** state propagation (from CC) | PASS |
| `/renew` | POST | **Lifecycle** extend expiry (from CC) | PASS |

Also mounted: `/api/v1/auth` (JWT login), `/api/v1/schools`, `/api/v1/admin`, `/api/v1/monitoring`.

## Security features

| Feature | Finding | Status |
|---|---|---|
| Heartbeat HMAC | `X-Timestamp` + `X-HMAC-Signature` over `timestamp|server_id|canonical_json(body)`, 5-min clock-skew window, 10-min replay window | PASS |
| Anti-piracy | License + fingerprint + heartbeat model; see docs/ANTI_PIRACY_AUDIT.md | PASS |
| Production guard | Weak/`dev-` prefixed password detected in production ⇒ fail-fast with token_urlsafe guidance | PASS |
| Rate limiting | `/school-verify` rate-limited | PASS |

## Test evidence

- `cd license-server && ../.venv312/Scripts/python.exe -m pytest tests/ -q` → **20 passed** (includes lifecycle endpoint tests).

## Notes

- LS storage is SQLite by default (single-node design); docker-compose deployment is available for Postgres-backed installs.
- Prior LS lifecycle fixes (suspend/revoke/renew + tests) preserved — FIXED AND VERIFIED via the 20-test suite.
