# License Audit

## Scope

This audit verifies the real license lifecycle across the Control Center, the external license server, and the School ERP backend. The goal is to confirm that school identity, license issuance, and server-side validation are bound to the correct tenant rather than to a frontend-only flag.

## Authoritative model

The architecture already contains a split between:

- Control Center: creates the customer/school record and issues a license key for that school.
- License server: is the authority that validates key format, ownership, and status.
- School ERP: validates the key server-side before allowing the school to proceed with setup and login.

The authoritative path is therefore:

1. School/customer created in the Control Center.
2. License is generated on the external license server for the school ID.
3. School ERP validates the returned key with `school_id` and/or `school_code` before activation.
4. Invalid, expired, mismatched, or suspended keys are rejected by the backend with real validation logic.

## Actual implementation references

- `control-center/backend/app/api/v1/endpoints/customers.py`
  - `create_school_with_license()` creates the school row, then triggers `generate_license_on_server()`.
- `control-center/backend/app/services/license_server_service.py`
  - Calls the external license server with the school ID when creating a license.
- `license-server/app/services/license_service.py`
  - Contains the source-of-truth license logic and validates school association.
- `backend/app/services/license_service.py`
  - Contains ERP-side validation and activation logic, including the active school/license checks.
- `control-center/backend/tests/test_directorate_workflow.py`
  - Verifies the end-to-end Flow: create school + license, validate with matching school ID, fail for wrong school ID, fail for invalid key.

## What is already correct

- The Control Center flow creates a school and then issues a license for that school, instead of a generic global key.
- The license server is treated as the authority for validity, not the frontend.
- Public validation routes are designed to accept a school identifier and key, so the verification can reject mismatches.
- The backend validation path checks format, existence, suspension, revocation, expiration, and school binding.
- The working business flow is already encoded in the tested end-to-end script: school creation, validation, mismatch rejection, invalid-key rejection, suspend/re-activate/revoke checks.

## Critical audit findings

### 1. School identity must remain the source of truth

A license key must never be treated as valid just because the format matches. The match must include the expected school identity. That is why the verify flow includes school-based checks and why a wrong `school_id` must return `valid = false`.

### 2. Frontend flags are display, not enforcement

Any UI state such as “license valid” is only an indicator. The server response is the truth. The audit confirms that the real enforcement is in the backend service and authenticate/verify responses.

### 3. Audit-phase rule: do not rewrite working license logic

The repository already contains a coherent architecture. During this audit phase, the correct action is to inspect, verify, and document the real design instead of modifying a working workflow in the name of “cleanup”.

## Audit verdict

The license system is implemented as a real multi-school pattern and is consistent with the project’s architecture: Control Center issues a license for a specific school, the license server remains the authority, and the ERP validates the license server-side.

This audit does not change the live logic. It preserves the current working flow and documents the actual business rules that are already in the code.
