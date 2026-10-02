# Multi-School Architecture Audit

## Tenant model

ZENOVA is structured as a multi-school platform whose tenant boundary is the school/customer record. The architecture uses `school_id` and linked records as the primary tenancy boundary.

## Core evidence in the codebase

- `backend/app/models/customer.py` and related school models define the school/customer entity as the business tenant.
- `backend/app/models/license.py` binds licenses to a school/customer record and tracks status and validity.
- `backend/app/models/user.py` and role-based access patterns are scoped to the school boundary.
- `backend/app/api/v1/endpoints/schools.py` and related endpoints operate with school-level scoping rather than a single global tenant.
- `control-center/backend/app/api/v1/endpoints/customers.py` creates a customer or school in the Control Center and attaches a license to that concrete school.

## The correct pattern

The correct multi-school pattern in this project is:

1. Each school has its own tenant record.
2. Each user belongs to a school or is a platform-level super-admin.
3. Licenses are associated with a specific school.
4. Validation must include the school identity when checking a license.
5. Login, data lookup, and feature access remain school-scoped.

## Why this matters

A multi-school system cannot trust a bare license key alone. Without the school association, one school could accidentally or maliciously validate a key for another school. The architecture already recognizes this and includes checks for school mismatch and invalid key format.

## Control Center vs School ERP split

This is a deliberate split:

- The Control Center manages the top-level platform and organizational governance.
- The School ERP handles school operations, education workflows, and local tenant management.
- The license authority lives outside both as the external validation service.

This separation is valid and intentional. It avoids forcing all operational logic into one app while keeping the license authority independent.

## Audit verdict

The multi-school model is substantially real and coherent. The codebase correctly treats school identity as the main isolation unit, and the license verification path respects that boundary.

The audit phase preserves this architecture and does not replace it with a flat single-school design.
