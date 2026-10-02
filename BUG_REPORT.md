# ZENOVA Bug Report

Generated: 2025-09-07

## Test Results Summary
- **Backend**: 548 passed, 6 warnings
- **Control Center**: 14 passed, 24 warnings
- **License Server**: 8 passed, 11 warnings
- **Frontend TypeScript**: No errors
- **Total**: 570 tests passed

---

## ✅ FIXED BUGS

### 1. TPM Test Isolation Bug (FIXED)
**File**: `backend/tests/test_license.py` (lines 12-18)
**Issue**: Global `_TPM_AVAILABLE` cache was set by `test_is_tpm_available_returns_bool` (first test), causing subsequent tests' `patch()` decorators to fail because the function returns early from cache.

**Fix**: Added `reset_tpm_cache` autouse fixture:
```python
@pytest.fixture(autouse=True)
def reset_tpm_cache():
    from app.services import tpm_service
    tpm_service._TPM_AVAILABLE = None
    yield
    tpm_service._TPM_AVAILABLE = None
```

**Impact**: All 5 TPM tests now pass consistently in any order.

---

## 🔴 CRITICAL BUGS (NOT FIXED)

### 2. Hardcoded Default Staff Password
**File**: `backend/app/api/v1/endpoints/staff.py:26`
```python
password = data.password or "changeme123"
```

**Risk**: New staff accounts created without explicit password get predictable default "changeme123".

**Recommended Fix**: 
- Generate cryptographically secure random password
- Or require explicit password in request
- Send temporary password via secure channel (email/SMS)

---

## 🟡 MEDIUM BUGS (NOT FIXED)

### 3. Bare Exception Handlers (50+ locations)
**Pattern**: `except Exception:` without logging, re-raising, or specific handling.

**Examples**:
- `backend/app/services/license_crypto.py` - 20+ occurrences
- `backend/app/services/tpm_service.py` - 6 occurrences
- `backend/app/core/scheduler.py` - 15+ occurrences
- `backend/app/api/v1/endpoints/auth.py` - multiple occurrences

**Risk**: Bugs silently swallowed, making debugging extremely difficult.

**Recommended Fix**: 
- Catch specific exceptions
- At minimum: `logger.exception("Error in X")` before returning/raising
- Or re-raise after logging

---

### 4. Potential IDOR (Insecure Direct Object Reference) Issues

#### 4a. Card Type Resolution - Missing School Filter
**File**: `backend/app/services/card_qr_service.py:24-34`
```python
def resolve_card_type(card_uid: str, db: Session) -> str | None:
    uid_hash = hash_card_uid(card_uid)
    if db.query(StudentCard).filter(StudentCard.card_uid == uid_hash).first():
        return "student"
    # ... checks StaffCard, ParentCard, EmployeeCard without school_id
```

**Risk**: If two schools have cards with same UID hash (collision), wrong card type returned. Card models DO have `school_id` column.

**Recommended Fix**: Add `school_id` parameter and filter queries.

#### 4b. FCM Relay - User Query Without School Context
**File**: `backend/app/services/fcm_relay.py:95-97`
```python
def _prefs_allow_push(db: Session, user_id: str) -> bool:
    pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == user_id).first()
```

**Risk**: Lower - `user_id` is globally unique primary key. But `NotificationPreference` and `PushDevice` models DO have `school_id`.

#### 4c. Corporate Service - Org-Level Only
**File**: `backend/app/services/corporate_service.py`
- Corporate models (`CorporateEmployee`, `CorporateDepartment`) do NOT have `school_id`
- This is intentional - corporate is org/Control Center level, not school-level
- **Status**: BY DESIGN - org isolation, not school isolation

---

## ✅ ALREADY FIXED (In Modified Files)

### 5. Timing Attack Protection (auth_service.py)
**Added**: Dummy bcrypt hash to equalize timing for missing users
```python
def _dummy_bcrypt_hash() -> str:
    """Cached bcrypt hash used only to equalize login timing for missing users."""
```

### 6. Constant-Time Master Setup Key Comparison (installer.py)
```python
if not hmac.compare_digest(data.master_setup_key.encode(), settings.master_setup_key.encode()):
```

### 7. WebSocket Security Enhancements (ws.py)
- Token blacklist check (`_is_token_blacklisted`)
- User active status check (`user.is_active`)
- Permission checks for NFC scans (`ATTENDANCE_MARK`, `STUDENT_CREATE`)

### 8. Removed Hardcoded Heartbeat Secret (heartbeat_service.py)
```python
# Before: sync_secret = settings.sync_secret or "dev-heartbeat-secret"
# After:  sync_secret = settings.sync_secret or ""
```

### 9. Datetime Timezone Fixes (grace_period_enforcer.py, license_crypto.py)
```python
if grace_start.tzinfo is None:
    grace_start = grace_start.replace(tzinfo=timezone.utc)
```

---

## 📋 RECOMMENDED ACTION PLAN

### Immediate (Critical)
1. [ ] Fix hardcoded "changeme123" password in `staff.py`
2. [ ] Add specific exception handling to replace bare `except Exception:`

### Short Term (High)
3. [ ] Add `school_id` filter to `resolve_card_type()` in `card_qr_service.py`
4. [ ] Add `school_id` filter to `_prefs_allow_push()` in `fcm_relay.py`
5. [ ] Audit all bare `except Exception:` handlers - add logging at minimum

### Medium Term
6. [ ] Add integration tests for IDOR scenarios (cross-school access attempts)
7. [ ] Add security test suite for timing attacks
8. [ ] Add dependency vulnerability scanning to CI

---

## VERIFICATION COMMANDS

```bash
# Run all backend tests
cd backend && C:\Users\john\Pictures\ZENOVA\.venv312\Scripts\python.exe -m pytest tests/ -q

# Run control-center tests
cd control-center/backend && C:\Users\john\Pictures\ZENOVA\.venv312\Scripts\python.exe -m pytest tests/ -q

# Run license-server tests
cd license-server && C:\Users\john\Pictures\ZENOVA\.venv312\Scripts\python.exe -m pytest tests/ -q

# Check TypeScript (frontend)
cd frontend && npm run type-check

# Check TPM tests specifically
cd backend && C:\Users\john\Pictures\ZENOVA\.venv312\Scripts\python.exe -m pytest tests/test_license.py::TestTpmService -v
```