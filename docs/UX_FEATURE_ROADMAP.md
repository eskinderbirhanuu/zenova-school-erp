# ZENOVA UX/Feature Roadmap — "Million-Dollar Grade" Pass

> Owner note (from user, Amharic): ስርዓቱ ለህጻናት የተሰራ አይመስልም — በሚሊዮን ዶላር ኢንቨስትሜንት የተሰራ fintech-grade ይመስል።
> ከማበላሸት በፊት ፕላን — ይሄ ፕላኑ ነው። እያንዳንዱ ዓይነት በዋዌ (wave) ተግብሮ በ git ይሸጋገራል።

**Constraints (unchanged, from ZENOVA prompt files / UNDERSTANDING.md):**
- Presentation lane only: NO changes to licensing/auth/RBAC/tenant-isolation logic; additive endpoints only.
- Design tokens only (no raw hex / `bg-blue-100` style chips); every surface must work in all themes incl. Glass; data surfaces stay opaque.
- Never remove an existing feature/button. Never weaken license verification.
- **Print is Control-Center-only**: schools submit card/ID print REQUESTS; ZENOVA CC staff approve and produce PDFs. School installs never print directly.
- No Alembic migrations, no dependency upgrades, no repo-wide formatting.

---

## Audit result (what exists vs. what is missing)

| Area | Exists today | Gap |
|---|---|---|
| NFC linking | `nfc_v2`: assign student/staff/parent/employee/bulk, scan, by-card lookup, scan-logs, recent cards | UX: assign wizard "easy path" (pick person → tap card → confirm) exists in registrar/nfc — needs polish, not rebuild |
| Card print (CC-only) | Backend complete: `POST /nfc/print-request` → `GET /nfc/print-requests` → `PATCH .../process` → `GET /nfc/print-card/{type}/{id}` (PDF) + `GET /nfc/card-qr/{uid}` PNG + per-school `card-design` | **CC UI missing**: no super-admin print-queue page. CC staff cannot see/approve/download. **WAVE P1** |
| Parent portal | dashboard (children, attendance %, grades, fees), invoices, payments, messages (raw recipient_email compose), wallet (raw `$` list) | **Parent cannot see child's teachers**; compose has no directory picker; wallet has no card visual. **WAVES M1/M2** |
| Teacher messaging | `/messages` send/read works; teacher messages page | No "pick a specific student's parent" picker. **WAVE M1** |
| Director ↔ parent | Same channel | Directory picker (student → guardians). **WAVE M1** |
| Excel import | `POST /students/import-excel` + template + export + error rows; license-gated (`restrict_import`) | Add **dry-run preview** mode (validate-only) + import UX report. **WAVE R2** |
| Finance | 47 endpoints; 12 frontend sections (billing/budgets/invoices/payments/ledger/journal/wallets/reconciliation/...) | Fintech polish: token colors, ETB `formatCurrency` everywhere, receipt/deposit flow check, sparkline KPIs. **WAVE F1–F2** |
| Update testing | Backup/restore runbook + heartbeat + version health | Staging strategy doc: this repo's live-preview dev server is the test bed; prod update flow = backup → update → health check. **WAVE U1 (doc only)** |
| QR speed | `/qr/*` + `nfc/scan` + scanner.py | Verify scan→result UI latency; token polish. **WAVE N1** |

---

## Waves (each = one commit, pushed)

### P1 — Control Center Card Print Queue (CC-only printing, made real)
- New super-admin page `/super-admin/card-print`:
  - Queue table of `GET /nfc/print-requests` (status: pending/approved/printed/rejected) with school name, card type, person, notes, requested time.
  - Actions: Approve / Reject (PATCH process), Download PDF (`/nfc/print-card/...`), QR PNG preview.
  - KPI strip: pending / approved today / printed / rejected.
  - Token badges only; dark-safe; nothing removed.
- Sidebar entry "Card Printing" under Control Center staff tools.
- Existing `nfc_v2` service permissions untouched (CARD_PRINT stays school-side requestor; CC superuser has all permissions).

### M1 — Messaging directory (parent ↔ teacher ↔ director)
- Backend (additive): `GET /parent-portal/teachers` → for each child: class → `teacher_grade_assignments` → teacher profile + subjects (via `teacher_subjects` + subject name) + user email for messaging.
- Backend (additive): `GET /students/{id}/guardians` (teacher/director, permission-gated by STUDENT_VIEW) → guardians with emails, so a teacher can pick "እስክንደር አባቷ" specifically.
- Parent UI: "Teachers" tab per child (photo-less, name/subject cards) + compose picker (child → teacher) filling recipient.
- Teacher UI: compose picker (my class students → guardian) filling recipient.
- Director UI: same picker over school students.
- Privacy: only directory info (names/subjects/emails) — no phone/address leakage beyond what each side already has.

### M2 — Parent wallet: Visa-grade card visual
- Card component (token gradient, masked number = student ID, wallet balance, school name) above the transaction list.
- Transactions: ETB via `formatCurrency`, token credit/debit colors, `timeAgo`.

### F1/F2 — Finance fintech polish (school-side + CC revenue)
- Sweep all `(finance)` + `director/finance` pages: `formatCurrency` ETB, token chips for status, KPI sparklines, deposit & receipt flows verified end-to-end; fix dead buttons if found (keep features).

### R1/R2 — Registrar beauty + import safety
- Registration table polish (light, elegant token tables, parent-child link visible).
- Import: dry-run `?dry_run=true` (additive) returning parsed rows + validation errors before commit; import result screen redesigned (counts, error table, downloadable template link).

### N1 — NFC/QR flow verification
- Registrar NFC page polish; scan flow latency check; CC-only print enforcement verified (already: request → CC approve → CC PDF).
- Permission flow documented: schools cannot access CC data; NFC links are created school-side, print happens CC-side.

### U1 — Update/staging doc
- Extend docs/RECOVERY_RUNBOOK.md: staging discipline (dev server test bed), backup-before-update, heartbeat health check after update.

---

## Acceptance (whole roadmap)
1. Every click on touched pages works against the real backend (verified via live MFA session).
2. No raw colors remain on touched pages; Glass/dark themes safe.
3. Nothing removed; additive endpoints only; pytest suite stays green (648+).
4. tsc clean; commits small and frequent; push per wave.
