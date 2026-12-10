# ZENOVA — End-to-End Workflows (verified)

All journeys below were executed against the **live local stack** this session-series.
Every persistence claim was verified with direct SQL against `zenova_db`, not by trusting UI success toasts.

## JOURNEY A — New student (registrar → system-wide visibility) ✅

```
Registrar login → /registrar/students/new → POST /students (201)
→ parent created + linked (POST /parents, POST /parents/{id}/link)
→ student appears in /students search (business-ID fallback verified)
→ teacher sees student in roster (staff-viewer guard)
→ attendance marked (Journey C)
→ parent sees child in /parent-portal/dashboard
```
Evidence (prior sessions + this session's guards): "Test Amde Kid" STU-2026-00001 exists,
is linked to roleparent, visible in parent portal (live-verified), has attendance records,
and appears in the Excel import dedupe logic. QR generate → 201 (license fix).

## JOURNEY B — Payment (finance → DB → journal → balance) ✅ VERIFIED THIS SESSION

```
Student exists (INV-2026-00001, outstanding 3000.50)
→ Finance login (MFA bootstrap: setup → TOTP verify → mfa/login → cookies)
→ POST /payments {invoice, student, amount 1000.50, method cash, idempotency-key}
→ 200 PAY-2026-00003
→ DB: payments +1 row (amount 1000.50)
→ invoices.paid_amount 3500.00 → 4500.50 (status partial)
→ journal_entries: JE-2026-00003 (double-entry)
→ idempotent replay with same key → 200, still exactly 1 payment row
→ audit: PAYMENT_RECORDED row
```
Receipt/numbering via real `payment_number` sequence; parent portal reflects invoice state.

## JOURNEY C — Attendance via QR (scan → validate → mark → idempotent) ✅ VERIFIED THIS SESSION

```
Admin generates QR (POST /qr/generate → 201, AES-GCM encrypted token)
→ Teacher scans: POST /scanner/attendance {qr_uuid, date}
→ validate_qr: uuid lookup → active/expiry checks
→ school check: student.school_id != scanner.school_id → 403 ✅ (RVA admin rejected)
→ permission check: PARENT scanner → 403 attendance.mark ✅
→ mark: hr_service.bulk_mark_attendance → 200 "Attendance marked"
→ duplicate scan → 200 "Already marked present" (no second row) ✅
→ tampered/unknown uuid → 200 {valid:false, "QR code not found"} ✅ (was 500 — fixed)
→ parent/student read own attendance via scoped /attendance (leak closed this session)
```
Other mechanisms: manual bulk mark (window 08:00–10:00 ET, idempotency header), NFC
implemented end-to-end in backend (`/nfc/*`, `/nfc_v2/*`) — 🚫 physical verification BLOCKED BY HARDWARE.

## JOURNEY D — Excel import (upload → validate → commit → visible everywhere) ✅

```
Registrar → /registrar/students/import
→ upload xlsx → column preview/mapping → validation report (row-level errors)
→ duplicate check (existing students detected)
→ confirm → POST /students/import-excel → transactional commit
→ imported students appear in /students, pickers, attendance, invoices
```
Verified in prior sessions with real test files including malformed rows (error report).
Import endpoints are permission-gated (STUDENT_CREATE) and audit-logged.

## JOURNEY E — Library (issue → guard → overdue return → fine → audit) ✅ VERIFIED THIS SESSION

```
Library login (rolelibrary)
→ Issue: POST /library/borrowings {Clean Code → Abebe Kebede, due +7d} → 200 borrowed
→ DB: books.available_quantity 5 → 4
→ Duplicate issue (same borrower, same book) → 400 "already has an active loan" ✅ (new guard)
→ (test) due_date forced to today-3
→ Return: POST /library/borrowings/{id}/return → 200
→ DB: status returned, return_date today, available_quantity 4 → 5
→ library_fines auto-row: Chaltu Abera | Clean Code | 3 days | Br 6.00 | unpaid ✅ (new)
→ audit_logs: BOOK_BORROWED, BOOK_RETURNED (with overdue note) ✅
→ fines list API: 200 (was 500) ✅ (fixed this session)
```

## Cross-role isolation proofs (this session)

| Probe | Before | After |
|---|---|---|
| PARENT GET /attendance | 250 rows (whole school) | 20 rows, only own 2 children |
| STUDENT GET /attendance | 250 rows | 10 rows, own only |
| TEACHER GET /attendance | 250 rows | 250 rows (staff — unchanged) |
| PARENT GET /students/{other}/documents | 200 (leak) | 404 |
| PARENT/STUDENT GET /exam-results?exam_id | unscoped | own-children only |
| PARENT/STUDENT marksheet | whole class | own-children rows only |
| RVA admin scanning ETA student QR | — | 403 cross-school |

## Regression

- `pytest`: **570 passed / 2 failed** — both pre-existing environment failures in
  `test_license.py::TestFingerprintBinding` (container lacks hardware fingerprint
  components; unrelated to app fixes).
- `tsc --noEmit`: **0 errors**.

## Automation — journey smoke suite (session 3)

Journeys B–E and the scoping matrix are now codified in
`backend/scripts/smoke_journeys.py` (runs inside the backend container; exit 0
= all pass). It provisions disposable smoke accounts wired to real demo
students, creates a self-contained exam fixture for the exam-results scoping
checks, replays every journey with DB evidence, and deactivates the smoke
accounts on teardown so the audit trail stays intact.

```
docker cp backend/scripts/smoke_journeys.py backend-api-1:/app/scripts/
docker exec backend-api-1 sh -c "cd /app && PYTHONPATH=/app python scripts/smoke_journeys.py"
```

Latest run: **30/30 passed** (S1 health · S3 scoping 11 · S4 payment 5 ·
S5 QR attendance 4 · S6 wallet 4 · S7 library 5).

## Cross-role isolation proofs (session 3, codified in the smoke suite)

- `GET /students/{id}` ownership gate (new this session): PARENT foreign -> 404,
  PARENT own child -> 200, STUDENT foreign documents -> 404.
- Exam-results scoping: PARENT -> child only, STUDENT -> self only,
  TEACHER -> all rows of the exam.
- Cafeteria orders with unknown payment methods -> 400 (no paid-looking order
  without money collected).

---

## Workflow J — supplier payment lifecycle with allocations and void (§10.25–§10.27)

**Status: PASS (live-verified 2026-10-01, demo school ETA-DEMO)**

1. *Allocate*: statement page → Record payment → per-PO amounts → one
   `SupplierPayment` + N `supplier_payment_allocations` + one balanced JE
   (Dr AP / Cr Cash) → SP number returned, statement/aging/PO lists all
   reflect per-PO slices. Verified: SP-2026-00002 (500+300, JE-2026-00314)
   and SP-2026-00003 (150+60, JE-2026-00402) through the real UI.
2. *Guards*: over-allocation 400; PO of another supplier 400; duplicate PO
   400; unknown PO 404; double-void 400; wrong-supplier path 404 — all
   asserted in the smoke suite (S11).
3. *Void*: mandatory reason → payment soft-deleted (allocations stop
   counting everywhere: per-PO lists, aging, statement) → balanced reversal
   JE (Dr Cash / Cr AP) → original JE flagged `is_reversed` +
   `reversed_entry_id` → `SUPPLIER_PAYMENT_REVERSED` audit row. Verified:
   JE-2026-00403 reversing JE-2026-00402; ledger re-rendered without the
   voided payment; totals restored.
4. *Isolation*: foreign-supplier statement/void → 404 (S12); tenant-B
   payment graph cleaned allocation-aware (S12/S13 residue zero).

Traced: UI → CSRF-protected API → permission check → service validation →
DB rows (payment/allocations/JE/audit) → response → React Query
invalidation → re-rendered statement, aging and dashboard.
