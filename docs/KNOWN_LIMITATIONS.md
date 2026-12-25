# Known Limitations — ZENOVA School ERP

**Date:** 2026-07-07
**Analyst:** Lead Software Architect (AI-Agent)

---

## Limitation 1: Corporate Data Is Scoped by Role, Not by a Tenant Column

### Description
`CorporateDepartment` and `CorporateEmployee` have no `school_id` column. Access is controlled at the route boundary: every corporate route requires one of the **platform** roles `ZENOVA_CORPORATE_ADMIN` or `SUPER_ADMIN` (`backend/app/api/v1/endpoints/corporate.py: CORPORATE_ROLES`). Within the database the rows remain globally queryable — there is no data-level fallback if a route gate is ever misconfigured.

### Status: intentional design decision (2026-10-27)
Corporate accounts are ZENOVA's own customers (companies whose staff get ID cards), not a school's records, and the only roles permitted to manage them are platform accounts that have **no** `school_id`. Filtering corporate queries by the caller's school would therefore hide every row from every permitted user, and backfilling existing rows to an arbitrary school would attach them to an unrelated tenant. The platform is the tenant; role gating is the isolation; the audit item (ZEN-018) is closed without a schema change.

### What protects the data today (regression-tested)
`backend/tests/test_corporate_tenant_scope.py` asserts that every corporate route carries a role dependency, that school-level roles (ADMIN, DIRECTOR, REGISTRAR, FINANCE, TEACHER, AUDITOR, HR) receive **403**, that `ZENOVA_CARD_OFFICER`/`ZENOVA_SUPPORT` are refused even though the permission matrix grants them corporate *read* permissions, and that the models/service signatures are still unscoped — so a future migration must update those expectations deliberately.

### If per-school corporate accounts are ever wanted
That is a product change, not a hardening task: it needs a `school_id` on both tables (nullable, backfilled to the owning school, then `NOT NULL`), school-admin roles added to `CORPORATE_ROLES`, the permission matrix and `(corporate)` navigation moved under a school context, and the console reworked. Do it as its own feature with a data backup, not as an incidental migration.

---

## Limitation 2: Settings PUT Still Accepts Arbitrary JSON (After Permission Fix)

### Description
`/settings PUT` currently accepts `data: dict` and stores it as a JSON blob. While the permission overflow is fixed (only `SETTINGS_MANAGE` can call it), the endpoint still accepts any JSON shape. There is no schema validation for the contents.

### Why It Cannot Be Solved Now
The `SchoolSettings` model uses a generic `settings_json` text column. Defining a strict Pydantic schema would require agreeing on all valid settings keys across all modules, which is a product-level decision beyond this security fix scope.

### Recommended Future Solution
Create a `SchoolSettingsUpdate` Pydantic schema with `TypedDict` or a structured model that validates allowed keys (e.g., `payment_gateway_id`, `branding_logo_url`, `academic_year_id`, etc.).

---

## Limitation 3: IGA Endpoints Use AUDIT_VIEW as a Proxy Permission

### Description
The fix for `/iga/metrics` and `/iga/health-summary` reuses `AUDIT_VIEW` because no dedicated infrastructure or IGA permission exists. This is semantically imprecise.

### Why It Cannot Be Solved Now
Adding a new permission enum value (`IGA_VIEW` or `INFRASTRUCTURE_VIEW`) requires updating the database role-permission mapping, the `Permission` class, and potentially the frontend permission matrix. This is a medium-sized change deferred to a future RBAC refinement cycle.

### Recommended Future Solution
Introduce `Permission.INFRASTRUCTURE_VIEW` and map it to `ADMIN`, `SUPER_ADMIN`, and a new `INFRASTRUCTURE_ADMIN` role.

---

## Limitation 4: NFC Card UID Enumeration Remains Possible

### Description
`/nfc/public/lookup` is an unauthenticated endpoint that returns whether a `card_uid` exists. This allows an attacker to enumerate valid card UIDs. The fix for the by-card endpoints prevents cross-tenant PII leaks, but the public lookup endpoint itself is still unprotected.

### Why It Cannot Be Solved Now
The public lookup is documented as a feature for third-party readers to verify ZENOVA card ownership. Removing it or adding authentication would break legitimate hardware integrations.

### Recommended Future Solution
Add a rate limit and a CAPTCHA or HMAC token requirement for the public lookup endpoint, or gate it behind an API key.

---

## Limitation 5: Parent Payments Amount Is Still Float in Endpoint Signature

### Description
`/parent-payments/create-session` and other payment endpoints accept `amount: float` in the query/path params, even though the database uses `DECIMAL(15,2)`. This can cause precision issues.

### Why It Cannot Be Solved Now
The audit prioritized cross-tenant IDOR and permission issues over the float-vs-Decimal contract breach. Updating these endpoints to use `Decimal` in the FastAPI signature requires updating the Pydantic schemas and potentially the frontend integration.

### Recommended Future Solution
Define a `Money` type alias (`Decimal = Field(..., decimal_places=2, ge=0)`) and apply it across all finance, cafeteria, and inventory schemas.
