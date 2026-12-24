# ZENOVA Round 3 — Backlog (weak spots, verified)

Every row was seen on the real two-machine setup (U = Control Center, S = school
server High School 2) during Round 3. `fixed` names the commit on
`feature/round3-real-school`; `open` means it is still in the product.

| # | Area | Problem | Evidence | Severity | Fixed? (commit) | Remaining |
|---|------|---------|----------|----------|-----------------|-----------|
| 1 | Setup wizard | Teacher step failed with 422: `TeacherCreate.phone` required, wizard had no phone field | wizard rehearsal `tmp/hs2_wizard.mjs` step 5 failed; S log 422 | High | **FIXED** `ce9ade8` (phone optional in API, phone input in wizard) | — |
| 2 | Teachers | `/teachers/{id}/assign-subjects`, `generate-qr`, `assign-nfc`, `get-subjects` matched only the `TCH-…` code; the wizard passes the profile UUID returned as `id` | wizard failed after teacher create; code read | High | **FIXED** `ce9ade8` (accept profile id or code) | — |
| 3 | Heartbeat | Startup heartbeat called `report_to_control_center` without a DB session → no school code → skipped; CC had no heartbeat row for the new school until the scheduler ran | `main.py` line ~337, CC `heartbeats` table | Medium | **FIXED** `ce9ade8` (opens `SessionLocal()`) | verify on final install |
| 4 | Grades | `POST /exam-results/bulk` → 500: audit `record_id` was a comma-joined list of UUIDs (>36 chars) | S log `StringDataRightTruncation`; b2c run 1 | High | **FIXED** `ce9ade8` (store first id) | — |
| 5 | Licence gate | `/nfc/card/{uid}`, `POST /students/{id}/assign-nfc`, `POST /students/{id}/generate-qr` had no `require_licensed_feature` → NFC worked while the plan said nfc=false | b2c run 1: assign-nfc 200 and scan 200 with nfc=false | **High** (licence enforced only on some routes) | **FIXED** `ce9ade8` (all three routes gated) | — |
| 6 | Student import | Row with `user_id` for a self-registered STUDENT account rejected: "user_id is not an unlinked student account" (self-registration sets `role_id`, no `user_roles` row; code read only `u.roles`) | b2b: 422 VAL_001 on portal link row | Medium | **FIXED** `ce9ade8` (accept `role_id` or `user_roles`) | — |
| 7 | Parent portal | No way to link a PARENT portal account to a Parent profile (parent dashboard 400 "User is not linked to a parent profile") | b2c run 1 parent portal 400 | High | **PARTLY FIXED** `ce9ade8`: `PATCH /parents/{id}` accepts `user_id` with validation; `ParentResponse.user_id` | No button in the registrar parents page yet (API only) |
| 8 | Student import | 2,000-row JSON import takes ~122–126 s (per-row id generation + refresh + sync queue) and nginx `proxy_read_timeout 120s` returned 504 while the server kept importing | b2b run 1: 504/non-JSON; server 122 s; final run 125.6 s success | Medium | **FIXED timeout** `ce9ade8` (300 s nginx read/send timeout) | Performance: ~16 rows/s; optimise id generation/batch inserts |
| 9 | Import | Duplicate `student_id` in one file: whole batch failed with raw unique violation (422 "Import failed: UniqueViolation"), not a row error | b2b run 2 `HS2-DUP-001` | Medium | **FIXED** `39cc511` (per-row duplicate detection, also against existing/soft-deleted rows) | — |
| 10 | Parents | `POST /parents/{id}/link` → 500: audit `record_id = "<parent_id>_<student_id>"` (73 chars > varchar(36)) | S log `StringDataRightTruncation`; b2b run 2 | High | **FIXED** `39cc511` (pass `parent_id`; `log_audit` truncates `record_id` to 36) | — |
| 11 | Finance | No direct payment reversal endpoint (`POST /payments/{id}/reverse` → 404). Reversal only through parent refund request + finance approval; journal reversal exists (`POST /journal-entries/{id}/reverse`) | b2c: 404 | Medium | **OPEN** | Add admin payment reversal/refund on the finance page |
| 12 | Licence API | `GET /licences/status/current` does not include school name / school code, while `/installer/verify-license` does | `tmp/r3_partc.py` (see report) | Low | **OPEN** | Add `school_name`, `school_code` to the current-status payload and show it in the school licence page |
| 13 | ID cards | `GET /card-design/{school_id}` → 404 until a design is saved for the first time (no default row) | b2c run 1 | Low | **OPEN (minor)** | Return a default design instead of 404 |
| 14 | Setup wizard | Wizard covers year → grades → sections → subjects → teacher only. School profile (name, address, logo) and terms live on dedicated pages/APIs (`PATCH /schools/me`, `POST /semesters`) | wizard code + b2a | Medium | **OPEN** | Add profile + terms steps to the wizard |
| 15 | Attendance | Marking is only allowed 08:00–10:00 Ethiopian time (`403 Attendance can only be marked between …`) — by design | b2c: teacher bulk 403 | Info | by design | None |
| 16 | Backups | Scheduled backup + `scripts/restore-backup.sh` + `backend/app/api/v1/endpoints/backup.py` exist; a full backup→destroy→restore drill on S and restore on a clean second stack was **not** run this round | repo files | Medium | **OPEN** | Run the restore drill (C3) |
| 17 | Time sync | No NTP / clock-drift status shown in the Control Center health page | no code found | Medium | **OPEN** | Add NTP status + clock drift warning |
| 18 | Updates | No tested upgrade/rollback path on S (version check, image pull, migration, rollback) | not implemented as one flow | Medium | **OPEN** | Design + test one upgrade and one rollback |
| 19 | Accessibility/UX | Only spot checks done (keyboard, contrast, mobile width, loading/error states not audited page by page) | — | Medium | **OPEN** | UX/a11y audit pass |
| 20 | Logs | Spot scan of school backend logs for passwords/licence keys/phone numbers; no structured redaction guarantee for national IDs | `tmp/r3_partc.py` log scan | Medium | **OPEN (verify)** | Add a log redaction test for personal data |
| 21 | Attendance window vs tests | Attendance positive path depends on the time window; the product has no admin setting to open the window | b2c | Low | **OPEN** | Configurable attendance window per school (env exists, not exposed) |

Uncommitted work in the local checkout (from before Round 3, 200+ files) was
left untouched and is **not** part of this branch's commits; the product built and tested in Round 3 is the committed HEAD (`66a754b`).

Row 11 — The refund request 500 error is fixed in `66a754b`. Still OPEN: admin payment reversal/refund on the finance page (no direct reversal endpoint).

Row 20 — Spot scan of school backend logs; no structured redaction guarantee for national IDs. Verification is BLOCKED: it needs S (192.168.1.6). Mark as NOT VERIFIED.
