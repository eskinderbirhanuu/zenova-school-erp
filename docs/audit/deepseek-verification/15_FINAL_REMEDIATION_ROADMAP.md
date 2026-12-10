# Final Remediation Roadmap

Ordered by verified risk and dependency. Each stage is independently shippable and testable.

## Stage 1 — Heartbeat verification (ZEN-037, ZEN-038, VER-002) — **implemented in this task**

- Replace the compound freshness predicate with two named bounds (future skew, past replay window).
- Constrain the legacy `HMAC(school_code)` path behind an explicit, default-off compatibility flag, and
  keep server-ID equality + freshness checks on it.
- Optional follow-up: nonce/TTL dedup for replay (VER-002).
- **Acceptance:** current accepted; +4 min accepted; +6 min rejected; −9 min accepted; −11 min rejected;
  days-ahead rejected; rejected requests persist nothing; legacy rejected by default, accepted only with
  the flag on.
- **Rollback:** revert `license_authority.py` + config flag; no schema change.

## Stage 2 — Control Center hash-only startup (ZEN-036) — **implemented in this task**

- Require a ≥12-character plaintext password only when no `SUPER_ADMIN_PASSWORD_HASH` is set.
- **Acceptance:** production starts with a valid hash and empty plaintext; plaintext-only short value still
  exits; hash remains the login credential.
- **Rollback:** revert the conditional; no data change.

## Stage 3 — Student import integrity (VER-001, VER-003, VER-004) — **implemented in this task**

- Typed `StudentImportRow`; server-set tenant/audit fields; `user_id` restricted to unlinked STUDENT
  accounts in the same school; two-phase validate-then-insert with a single commit; 422 when every row
  fails.
- **Acceptance (all passing):** foreign `user_id` rejected with no row; body `registered_by` ignored; one
  bad row among good rows imports exactly the good rows and reports the true count; all-bad body yields
  422; insert failure rolls back once and reports an error.
- **Rollback:** revert four files; no schema change.

## Stage 4 — Public registration (ZEN-006) — product decision required

Options: disable for school installs, require an invite/enrolment code, or require email verification +
existing student link. Do not pick silently; it changes onboarding.

## Stage 5 — Tenant defence in depth (SEC-1/DB-1)

- Add a scoped-query test harness that fails when a query omits `school_id`.
- Consider RLS only if the deployment is multi-tenant in one database; document the decision.
- **Acceptance:** a synthetic unscoped query is caught by the harness.

## Stage 6 — Rate limiting (ZEN-013, SEC-5)

- Atomic `INCR` + `EXPIRE NX` (or Lua), separate login/MFA buckets, alert on 503 rate.
- **Acceptance:** concurrent burst never exceeds the limit; MFA lockout does not block password login.

## Stage 7 — Accessibility backlog (ZEN-009, A11Y-1..4)

- Add axe on the top 20 pages; wire `aria-invalid`/`aria-describedby`; focus-trap the MFA dialog; take the
  255-control backlog down screen by screen using the existing static test.

## Stage 8 — API contract consistency (API-1, FORM-1)

- Standardize list responses (or add a contract test asserting the declared shape per route); document the
  import body; consider accepting both import shapes during migration.

## Stage 9 — Feature flags (ZEN-021)

- Add `feature_<module>` settings + `/config/features` keys + nav gating for Telebirr, NFC, QR, Library,
  Cafeteria, AI Assistant, SMS. Licence gating stays as the second layer.

## Stage 10 — Infrastructure (INF-1..5, REL-3, ZEN-005 commit)

- Static lease or compose-DNS upstream; CSP for `nginx.cc.conf`; archive `school-erp/`; post-`docker load`
  image-ID verification in `deploy.sh`; script the `.next/static` copy; uptime probe + log shipping;
  commit the working-tree security fixes so a clean checkout does not regress.

## Stage 11 — Housekeeping

- LS `lifespan` migration (ZEN-031), `utcnow` cleanup (ZEN-032), NFC disclosure decision (ZEN-020),
  staff-token deletion on rejected verify (ZEN-034), documentation corrections (ZEN-023).

## Sequencing rationale

Stage 1–2 are the only open items that are both security-relevant and low-risk to change, so they come
first. Stages 3–6 require product decisions or broader refactors. Stages 7–11 are quality work that can
run in parallel with feature development.
