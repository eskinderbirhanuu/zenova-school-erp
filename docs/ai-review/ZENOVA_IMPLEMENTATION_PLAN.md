# ZENOVA IMPLEMENTATION PLAN

**Based on:** ZENOVA_FULL_CODEBASE_REVIEW.md  
**Date:** 2026-08-22  
**Priority:** P0 Critical + P1 High items only

---

## Phase 1 — Critical Security (P0)

### 1.1 Row-Level Security Middleware
**Finding:** SEC-MT-001 (P0)  
**Effort:** 2 days  
**Files:** `backend/app/core/tenant.py` (new), `backend/app/main.py`, all service files

**Approach:**
Create a `TenantMiddleware` that extracts `school_id` from the authenticated user and injects it into a request-scoped context. All service queries must then check this context.

```python
# backend/app/core/tenant.py
from contextvars import ContextVar
_current_school_id: ContextVar[str | None] = ContextVar('current_school_id', default=None)

def get_current_school_id() -> str | None:
    return _current_school_id.get()

def set_current_school_id(school_id: str | None):
    _current_school_id.set(school_id)
```

**Service-level enforcement:**
- `get_student_by_card()` — require school_id match
- `scan_nfc()` — require school_id on card
- `verify_license()` — require school binding
- All list endpoints — auto-filter by school_id

### 1.2 Payment Race Condition Protection
**Finding:** FIN-001 (P0)  
**Effort:** 0.5 day  
**Files:** `backend/app/services/finance_service.py`

**Approach:**
```python
# In create_payment():
invoice = db.query(Invoice).filter(Invoice.id == invoice_id).with_for_update().first()
if invoice.status == "paid":
    raise ConflictException("Invoice already paid")
```

### 1.3 RSA Key Externalization
**Finding:** LIC-002 (P0)  
**Effort:** 0.5 day  
**Files:** `backend/app/licensing/private_key.py`, `backend/app/licensing/public_key.py`, `backend/app/config.py`

**Approach:**
- Add `LICENSE_PRIVATE_KEY_PEM` and `LICENSE_PUBLIC_KEY_PEM` env vars
- Fall back to generated keys if not provided (dev mode)
- Never ship production keys in Docker images

### 1.4 Token Type Validation
**Finding:** SEC-AUTH-001 (P0)  
**Effort:** 0.5 day  
**Files:** `backend/app/core/auth_deps.py`

**Approach:**
- Add `aud` (audience) claim to tokens
- Validate audience matches expected endpoint type
- Add token issuer validation

---

## Phase 2 — Data Integrity (P1)

### 2.1 Database Index Migration
**Finding:** BE-PERF-002 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/alembic/versions/add_missing_indexes.py` (new)

**Indexes to add:**
```sql
CREATE INDEX ix_invoices_student_id ON invoices(student_id);
CREATE INDEX ix_payments_invoice_id ON payments(invoice_id);
CREATE INDEX ix_payments_student_id ON payments(student_id);
CREATE INDEX ix_attendance_student_id ON attendance(student_id);
CREATE INDEX ix_exam_results_student_id ON exam_results(student_id);
CREATE INDEX ix_exam_results_section_id ON exam_results(section_id);
CREATE INDEX ix_nfc_scan_logs_reference_id ON nfc_scan_logs(reference_id);
CREATE INDEX ix_nfc_scan_logs_card_uid ON nfc_scan_logs(card_uid);
CREATE INDEX ix_student_cards_card_uid ON student_cards(card_uid);
CREATE INDEX ix_staff_cards_card_uid ON staff_cards(card_uid);
CREATE INDEX ix_parent_cards_card_uid ON parent_cards(card_uid);
```

### 2.2 N+1 Query Fixes
**Finding:** BE-PERF-001 (P1)  
**Effort:** 1 day  
**Files:** `backend/app/api/v1/endpoints/students.py`, `parents.py`, `teachers.py`

**Approach:**
Add `joinedload()` for related entities in list endpoints:
```python
students = db.query(Student).options(
    joinedload(Student.class_),
    joinedload(Student.section),
    joinedload(Student.parents),
).filter(Student.school_id == school_id).all()
```

### 2.3 Permission Check Optimization
**Finding:** ARCH-001 (P1)  
**Effort:** 1 day  
**Files:** `backend/app/core/permissions.py`

**Approach:**
- Replace `SessionLocal()` with Redis cache
- Cache user permissions with 5-minute TTL
- Invalidate on role/permission changes

### 2.4 Refund Authorization
**Finding:** FIN-002 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/app/services/finance_service.py`, `backend/app/api/v1/endpoints/finance.py`

**Approach:**
- Add `approved_by` field to Refund model
- Require `finance.approve` permission for refund creation
- Add approval workflow

---

## Phase 3 — Multi-Tenancy (P1)

### 3.1 NFC School Isolation
**Finding:** NFC-001, NFC-002 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/app/services/nfc_v2_service.py`

**Approach:**
- `scan_nfc()` — verify card's school_id matches current user's school
- `assign_employee_card()` — set school_id from current context
- Add school_id filter to all card lookup functions

### 3.2 License School Binding
**Finding:** LIC-001 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/app/services/license_service.py`

**Approach:**
- `verify_license()` — add school_id parameter
- Reject verification if license is bound to different school
- Log cross-school verification attempts

### 3.3 Superuser School Access Logging
**Finding:** SEC-MT-002 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/app/core/permissions.py`, `backend/app/core/audit.py`

**Approach:**
- When superuser accesses non-own-school data, log the access
- Add `accessed_school_id` to audit log
- Alert on suspicious cross-school access patterns

---

## Phase 4 — Frontend (P1)

### 4.1 TypeScript Error Fixes
**Finding:** FE-TS-001 (P1)  
**Effort:** 1-2 days  
**Files:** Multiple dashboard pages

**Approach:**
- Run `npx tsc --noEmit` to list all errors
- Fix errors in priority order (security → functionality → style)
- Remove `ignoreBuildErrors: true` after all errors fixed

### 4.2 Three.js Lazy Loading
**Finding:** FE-PERF-001 (P2)  
**Effort:** 0.5 day  
**Files:** `frontend/src/components/3d/dynamic.tsx`

**Approach:**
```typescript
// Already partially implemented in dynamic.tsx
// Verify it's used everywhere instead of direct imports
const AnimatedBackground = dynamic(() => import('./animated-background'), { ssr: false })
```

### 4.3 Legacy Page Migration
**Finding:** FE-LEGACY-001 (P2)  
**Effort:** 1 day  
**Files:** `frontend/src/app/(legacy)/` → respective role groups

**Approach:**
- Migrate `academic/timetable` → `(admin)/admin/timetable`
- Migrate `library` → `(library)/library`
- Migrate `cafeteria` → `(cafeteria)/cafeteria`
- Delete `(legacy)` group

---

## Phase 5 — Backend Quality (P2)

### 5.1 Bare Exception Cleanup
**Finding:** BE-ERR-001 (P2)  
**Effort:** 1 day  
**Files:** 12+ service files

**Approach:**
- Replace `except Exception` with specific exception types
- Add `logger.exception()` for unexpected errors
- Create service-specific exception classes

### 5.2 View-Only Permission Fix
**Finding:** SEC-AUTHZ-002 (P2)  
**Effort:** 0.5 day  
**Files:** `backend/app/core/permissions.py`

**Approach:**
```python
def has_permission(user: User, permission: str) -> bool:
    if user.is_superuser:
        return True
    if user.is_view_only:
        # Allow all view/read permissions
        if permission.endswith('.view') or permission.endswith('.read') or permission.endswith('.list'):
            return True
        return False
    user_perms = get_user_permissions(user)
    return permission in user_perms
```

### 5.3 X-Forwarded-For Spoofing Fix
**Finding:** SEC-AUTH-002 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/app/core/auth_deps.py`

**Approach:**
```python
def get_client_ip(request: Request) -> str:
    if not settings.trusted_proxies:
        # No trusted proxies configured — never trust X-Forwarded-For
        return request.client.host if request.client else "unknown"
    # ... existing logic
```

---

## Phase 6 — Testing (P1)

### 6.1 Multi-Tenant Isolation Tests
**Finding:** TEST-001 (P1)  
**Effort:** 1 day  
**Files:** `backend/tests/test_tenant_isolation_comprehensive.py` (new)

**Tests:**
- School A admin cannot read School B students
- School A teacher cannot write School B attendance
- Superuser access to non-own-school is logged
- NFC card from School A rejected on School B scanner

### 6.2 Payment Race Condition Tests
**Finding:** TEST-002 (P1)  
**Effort:** 0.5 day  
**Files:** `backend/tests/test_finance_concurrent.py` (new)

**Tests:**
- Two concurrent payments on same invoice — only one succeeds
- Payment + refund race condition
- Idempotency key enforcement

---

## Implementation Order

| Day | Phase | Tasks |
|-----|-------|-------|
| Day 1 | P0 Security | Tenant middleware + Payment locking |
| Day 2 | P0 Security | RSA key externalization + Token validation |
| Day 3 | P1 Data | Index migration + N+1 fixes |
| Day 4 | P1 Auth | Permission optimization + XFF fix |
| Day 5 | P1 Tenancy | NFC isolation + License binding |
| Day 6 | P1 Frontend | TS errors + Legacy migration |
| Day 7 | P1 Testing | Tenant tests + Payment tests |
| Day 8 | P2 Quality | Exception cleanup + View-only fix |

---

## Risk Assessment

| Change | Risk | Mitigation |
|--------|------|------------|
| Tenant middleware | Medium — could break existing queries | Gradual rollout with feature flag |
| Payment locking | Low — well-understood pattern | Test with concurrent requests |
| RSA key externalization | Medium — key management complexity | Fallback to generated keys |
| Index migration | Low — additive only | Rollback support in migration |
| TS error fixes | Low — incremental | Fix one file at a time |

---

## Success Criteria

After implementation:
1. ✅ No cross-school data access possible without explicit authorization
2. ✅ No double-payment on concurrent requests
3. ✅ RSA keys not in source code
4. ✅ Permission checks use <2ms (Redis cache)
5. ✅ All TypeScript errors resolved
6. ✅ 90%+ test coverage on security-critical paths
7. ✅ Zero P0 findings remaining

---

*Document generated by MIMO 2.5 — 2026-08-22*
