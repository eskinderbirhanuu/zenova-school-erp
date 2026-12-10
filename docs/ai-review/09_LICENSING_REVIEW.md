# Licensing Review

## Lifecycle
License services generate/validate formats, create and activate records, bind licenses to schools, update status, and report status. `license_crypto.py` supports RSA-signed license files, environment-aware hardware fingerprints, cached status, offline grace periods, and hardware binding. `license_authority.py` exposes organization verification/heartbeat endpoints.

## Strengths
- Legacy and v2 key formats include structural validation; v2 includes a checksum.
- License activation stores school binding and records audit data.
- RSA signature verification and public-key verification paths exist.
- Hardware/environment binding and offline grace windows are explicit.
- Super-admin/installer flows and feature gates are present.

## Risks and Gaps
- License verification format validation is not itself authorization; callers must also enforce school/server binding.
- Hardware fingerprints vary by Docker/VM/bare metal and may be brittle after legitimate infrastructure changes; recovery/rotation behavior needs testing.
- Cached license state can delay revocation until expiry/invalidation; operational invalidation must be documented.
- Cloud/offline renewal, tamper resistance, key rotation, and private-key deployment are **UNVERIFIED — requires runtime verification**.
- Authority heartbeat behavior should reject bad signatures rather than persist an apparently normal status; inspect and test the configured-secret/no-secret modes.

## Recommendations
Use signed, versioned license claims with explicit school/server IDs, key IDs and rotation, short bounded cache TTLs, auditable activation/revocation, strict TLS for authority calls, and integration tests for renewal, expiration, replay, binding mismatch, clock skew, and offline grace expiry.
