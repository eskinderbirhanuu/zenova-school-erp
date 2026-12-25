# Quick Reference: Critical Bugs to Fix

**Date:** 2026-10-26  
**Status:** 3 bugs confirmed by independent audit

---

## 🔴 ZEN-001: Student Export Broken (HIGH)

**File:** `backend/app/api/v1/endpoints/students.py`

**Problem:**
```python
Line 112: @router.get("/students/{student_id}")      # ⚠️ Matches first
Line 277: @router.get("/students/export-excel")      # ❌ Never reached
```

**Fix:**
```python
# Move line 277 BEFORE line 112
@router.get("/students/export-excel")               # ✅ Static first
def export_students_excel(...): ...

@router.get("/students/{student_id}")                # ✅ Parameterized after
def get_student(...): ...
```

**Time:** 15 minutes  
**Impact:** Registrars and admins can export student rosters again

---

## 🔴 ZEN-002: Device Changes Broken (HIGH)

**File:** `backend/app/api/v1/endpoints/licenses.py`

**Problem:**
```python
Line 81:  @router.get("/licenses/{license_id}")      # ⚠️ Matches first
Line 163: @router.get("/licenses/device-changes")    # ❌ Never reached
```

**Fix:**
```python
# Move line 163 BEFORE line 81
@router.get("/licenses/device-changes")              # ✅ Static first
def list_device_change_requests(...): ...

@router.get("/licenses/{license_id}")                # ✅ Parameterized after
def get_license(...): ...
```

**Time:** 15 minutes  
**Impact:** Anti-piracy device review feature works

---

## 🟡 ZEN-003: Teacher Self-Edit Will Fail (MEDIUM)

**File:** `backend/app/api/v1/endpoints/teachers.py`

**Problem:**
```python
Line 72:  @router.patch("/teachers/{teacher_id}")    # ⚠️ Matches first
Line 237: @router.patch("/teachers/me")              # ❌ Never reached
```

**Fix:**
```python
# Move line 237 BEFORE line 72
@router.patch("/teachers/me")                        # ✅ Static first
def update_my_profile(...): ...

@router.patch("/teachers/{teacher_id}")              # ✅ Parameterized after
def update_teacher(...): ...
```

**Alternative:** Remove the endpoint if unused

**Time:** 15 minutes  
**Impact:** Future self-service feature will work

---

## ✅ Testing After Fix

```bash
# Backend tests
cd backend && python -m pytest tests/ -q
# Should show: 715 passed

# Route resolution test (add after fixing)
pytest tests/test_route_resolution_order.py -v
# Should show: All static routes resolve correctly

# Manual verification
# 1. Log in as REGISTRAR
# 2. Go to Students page
# 3. Click Export button
# 4. Should download students.xlsx (not 404)
```

---

## 📋 Implementation Checklist

- [ ] Fix ZEN-001 (students.py)
- [ ] Fix ZEN-002 (licenses.py)
- [ ] Fix ZEN-003 (teachers.py)
- [ ] Run backend test suite
- [ ] Add route resolution guard test
- [ ] Update CHANGELOG.md
- [ ] Deploy to staging
- [ ] Manual verification in browser
- [ ] Deploy to production

**Total time:** ~2 hours (including testing and deployment)

---

**Source:** `docs/audit/2026-10-26_02_CRITICAL_FINDINGS.md`
