# Licence architecture decision — Control Center vs `license-server/`

Date: 2026-12-18
Branch: `feature/two-machine-license-test`

## Decision

**The Control Center is the customer-facing licence authority a school points at.**
`license-server/` is the internal signing/issuance service that the Control Center
calls. A school sets one address:

```
ZENOVA_LICENSE_SERVER=https://<control-center>
```

Nothing is deleted in this round.

## What the code actually does

- `control-center/backend/app/api/v1/endpoints/licenses.py`
  - `POST /api/v1/licenses/generate-key` calls the licence server
    (`POST {LICENSE_SERVER_URL}/api/v1/license/generate`, admin token) and stores a
    local `License` row. The key is `ZNV-{M|B|O|T}-{base58 43-44}-{CRC32 8}` (V2).
  - `POST /api/v1/licenses/{id}/suspend|activate|revoke|renew` change the local row
    and propagate to the licence server (`/suspend`, `/reactivate`, `/revoke`, `/renew`).
  - `POST /api/v1/licenses/validate-public` validates the local row (format, key
    existence, school binding, active flag, expiry, status) and then asks the licence
    server `POST /api/v1/license/verify` (admin token) with the school code. If the
    licence server is reachable and says invalid, the school gets that answer. If the
    licence server is unreachable, the local answer is returned with
    `License is valid (local fallback)`.
- `license-server/`
  - Stores licences in its own database (`data/zenova_cloud.db` by default) with
    `school_code` binding, status (ACTIVE/SUSPENDED/REVOKED/EXPIRED), expiry,
    `max_users`, and `machine_fingerprint`.
  - `verify_license` rejects unknown keys, wrong school code, suspended/revoked/expired
    licences, expiry dates in the past, and a fingerprint different from the stored
    one. First verify pins the fingerprint.
  - Public `POST /api/v1/license/school-verify` accepts either a school JWT or an
    HMAC signature using `HEARTBEAT_SECRET` (same value as the school's `SYNC_SECRET`).
    `POST /api/v1/license/verify` requires a licence-server admin token.
- `backend/app/services/license_authority_client.py` (school side) tries contracts in
  this order and uses the first HTTP 200:
  1. `POST /api/v1/license/school-verify` (canonical licence-server/org contract)
  2. `POST /api/v1/license/verify` (admin contract; the school has no admin token)
  3. `POST /api/v1/licenses/validate-public` (Control Center contract)
  A transport error returns `None` (caller then uses offline grace). A JSON
  `{"valid": false}` is treated as an authority decision.
- The Control Center is the only one of the two that a school can use with a single
  setting and no shared heartbeat secret: the school calls `validate-public`, and the
  Control Center talks to the licence server with its own admin credentials. The
  licence server is an internal dependency and is never exposed to customers.
- The school also has an RSA `.lic` file verifier (`backend/app/licensing/coreval*`,
  `license_crypto.py`, public key in `public_key.py` / `embedded_key.h`). Keys issued
  by the Control Center are validated remotely through the authority; the RSA path is
  for signed `.lic` files and does not replace the authority check.

## Why this decision

- It matches the customer guide (`docs/CUSTOMER_INSTALL_GUIDE.md` §3) and the
  `school-erp/docker-compose.yml` wiring, which maps `ZENOVA_LICENSE_SERVER` to
  `LICENSE_SERVER_URL` and `CONTROL_CENTER_URL`.
- The school then needs one URL, and heartbeat + public verify use the same endpoint.
- The licence server stays private; its admin API needs credentials a school must not
  have.

## Open points (not changed this round)

- `validate-public` returns the local answer as valid if the licence server is
  unreachable (`License is valid (local fallback)`). This is a fail-open path for
  administrative actions such as suspend when the internal service is down; it should
  be reviewed separately.
- `license-server/` and the Control Center both keep licence state; the propagation is
  best-effort and recorded in the audit detail (`license server propagation FAILED`).
  They can disagree if a propagation call fails.
- Heartbeat HMAC (`HEARTBEAT_SECRET` = school `SYNC_SECRET`) is only needed when a
  school calls the licence server directly; with the Control Center path, the school
  heartbeat to the Control Center carries no shared secret (it is a liveness/id update
  by school code, rate-limited per IP).
