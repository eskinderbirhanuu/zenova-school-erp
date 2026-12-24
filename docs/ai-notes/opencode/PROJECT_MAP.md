# PROJECT_MAP.md — ZENOVA opencode cc-license-hardening lane (≤150 lines)

## Scope
Worktree: C:\Users\john\Pictures\zenova-opencode, branch opencode/cc-license-hardening, base 66a754b.
Never touch the main folder (may hold Freebuff/Cursor/Antigravity uncommitted work).
Goal: Control Center + license hardening (Phase 0 → A8).

## Folders and roles
- backend/              — school ERP backend (FastAPI, SQLAlchemy, Alembic). Source of license checks.
- license-server/       — separate FastAPI authority that issues/verifies school licenses (round 2/3).
- control-center/backend/ — org/Control Center: license lifecycle, heartbeats, school resolution, MFA.
- control-center/frontend/ — Next.js Control Center UI.
- license-server/app/licensing/ — not yet found; coreval/private/public key files are under backend/app/licensing/.
- deploy/               — docker-compose stacks, install.sh, nginx, .env examples.
- docs/                 — indexed architecture/security/drift docs (docs/README.md).
- mobile-app/           — Expo app for parents/students/teachers.
- frontend/             — school ERP frontend (Next.js standalone + middleware).
- scripts/              — build/seed/helper scripts (used by opencode).

## Licensing code (backend/) — where the school-side license gate lives
- backend/app/services/license_crypto.py  (45 KB): verify_license_file, validate_license_at_startup, refresh_license_from_authority, clock_rollback_detected, CLOCK_ROLLBACK_TOLERANCE (24h), LICENSED_FEATURES (nfc/qr/import/id_card), restrict_flags_for_features, machine fingerprint + environment detection (VM/dmi), LIC_FILE_PATHS.
- backend/app/services/license_service.py (18 KB): issue/verify/activate/suspend/reactivate/revoke/renew + audit events.
- backend/app/licensing/coreval.c (213 lines): C extension verify_lic_file; embeds PUBLIC RSA key at compile time; RSA-PSS SHA-256; base64 payload/signature parsing; falls back to license_crypto.verify_license_file.
- backend/app/licensing/coreval_wrapper.py: wrapper; uses C extension if importable else pure Python fallback.
- backend/app/licensing/private_key.py: reads LICENSE_PRIVATE_KEY env (base64 PEM) or backend/keys/license_private.pem (dev fallback). Never read by school side.
- backend/app/licensing/public_key.py: public key loader used by school side (path only).
- backend/app/services/license_validator.py: local validation entry point (used by auth_deps).
- backend/app/core/auth_deps.py: role + license check middleware (calls get_cached_license_status).
- backend/app/services/heartbeat_service.py: apply remote control directives, write license:status to Redis.
- backend/app/services/license_authority_client.py: client to call /api/v1/license/ping + /license/school-verify (org).
- backend/app/api/v1/endpoints/activate.py: super-admin bootstrap, TOTP MFA setup/confirm/verify, recovery codes.
- backend/app/api/v1/endpoints/features.py: /config/features public endpoint.
- backend/app/core/permissions.py / error_codes.py: PERM_001 etc.
- backend/app/config.py: Settings (HEARTBEAT_INTERVAL_HOURS, LICENSE_SERVER_URL, APP_MODE...).
- backend/app/core/server_identity.py: server_id / school_code identity file (runtime).
- alembic: exactly one head; migrations must be reversible.

## Control Center (control-center/backend/) — org side license authority
- app/api/v1/endpoints/licenses.py: /validate (admin), /validate-public (school-side public; queries authority then falls back locally), activate/suspend/revoke/renew/deactivate, audit logging.
- app/api/v1/endpoints/customers.py: customers list/create + school-with-license (creates license row).
- app/api/v1/endpoints/partners.py: /schools/heartbeat (public, unauthenticated, writes Heartbeat row, returns {found, school_code, is_active, license_status, features, control:{suspend,force_verify,message}}), /schools/resolve (public APU mobile resolution by code/domain), /config (public remote config: minimum_version/maintenance_mode/features).
- app/api/v1/endpoints/monitoring.py: /health/live, /health/ready, /health/services.
- app/api/v1/endpoints/auth.py: login/change-password/MFA setup/confirm/verify/me/verify.
- app/api/v1/router.py — mounts all routers; fastapi 0.138 wraps routes in _IncludedRouter wrappers.

## License-server (license-server/) — standalone authority (Round 2/3; possibly parallel path)
- app/services/license_service.py: generate_license_key (ZNV-{TYPE}-base58{32B}-CRC32), create_license, verify_license (status expiring/suspended/revoked/fingerprint binding), activate_license (one machine fingerprint), audit events.
- app/api/v1/endpoints/licenses.py: ping / verify / activate / generate / suspend / reactivate / revoke / renew (+ HMAC-verified school_verify).
- app/api/v1/endpoints/auth.py: admin/school login tokens.
- app/models/models.py: SchoolLicense, LicenseStatus (ACTIVE/SUSPENDED/REVOKED/EXPIRED/PENDING), LicenseAuditEvent.
- tests/: test_license_lifecycle, test_school_binding, test_license_features, test_reactivate, test_school_verify_hmac, test_security.

## Known gaps / notes
- Round 2/3 docs say U runs Control Center + license server; docs may disagree with actual code — note discrepancies in DECISIONS.md.
- verify_license_on_server_public / authority URL + HMAC signing details in license_authority_client.py.
- Heartbeat: school→CC reports liveness; CC replies with control directive (suspend/resume/force_verify). Returned heartbeat response must include school name + school code (verify + fix).
- Mobile app (mobile-app/) resolves server via CC resolve endpoint, gates on license, feature gates per LICENSED_FEATURES.
- License key format at school: SAL-… or legacy ZNV-XXXX-XXXX-XXXX-XXXX or the 256-bit ZNV-{TYPE}-{base58}-{CRC}.

## Ports / stacks
- Deployed stacks use docker-compose; opencode uses separate projects zenova-oc* on ports 18000–18999, volumes oc_*. Do not touch existing Freebuff stacks (zenova-deploy etc.).

## Links
- docs/README.md index; docs/AUDIT* for security findings; PROGRESS.md for earlier work summary.
