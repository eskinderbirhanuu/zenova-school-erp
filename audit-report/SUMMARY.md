# ZENOVA — Audit Summary / የኦዲት ማጠቃለያ

**Repository:** `eskinderbirhanuu/zenova-school-erp`
**Audited base:** `licence-remote/particle1-2026-12-28` @ `54cc921` (recommended release base —
see `BRANCHES.md`)
**Audit branch:** `arena/1b90da18-zenova-school-erp`
**Date:** 2026-12-29 · **Auditor:** independent automated audit (Arena Agent Mode)
**Scope:** 7 phases (branches, build & run, licensing/Control Center, every role, security,
operations, UI/UX & code quality). Evidence labels: CONFIRMED / CODE-ONLY / SUSPECTED.

---

## 1. Verdict — **NOT READY** for a paid production release

> **NOT READY.**
> The school ERP itself is largely functional and fast (payment idempotency, concurrency,
> role logins, bulk import, 2 000-student performance all passed). The **licensing layer and
> the backup/restore layer — the two things a paying customer depends on for control and for
> safety — fail in ways that are reproducible in minutes**, and the branch strategy makes the
> tree unreleasable: `main` has not been updated since 2026-08-24 and the product lives on
> 108 side branches, 95 of which are whole-tree i18n snapshots.
>
> A **supervised pilot** (single school, vendor-operated server, no licence enforcement relied
> upon) is defensible once items 1–4 of `ROADMAP.md` are fixed. A **commercial release is
> not**.

### ውሳኔ (Amharic)

> **ለክፍያ የሚወጣ ምርት ዝግጁ አይደለም።**
> የትምህርት ቤቱ ሲስተም (ERP) በአጠቃላይ ይሠራል፤ የክፍያ መደብ (payment) ድግግሞሽን የሚከላከል
> ሥራ፣ ተመሳሳይ ጊዜ የሚደረግ ክፍያ፣ የሁሉም ሚናዎች መግቢያ፣ የተማሪዎች በጅምላ ማስገባት እና በ2,000
> ተማሪዎች ላይ የፍጥነት ሙከራ በተሳካ ሁኔታ ተጠናቀዋል። ነገር ግን ደንበኛው በቀጥታ የሚመረኮድባቸው ሁለቱ
> ክፍሎች — **የፍቃድ (licence) ቁጥጥር** እና **የመረጃ ምትኬና መመለስ (backup/restore)** — በደቂቃዎች
> ውስጥ ሊደገሙ በሚችሉ መንገዶች ይወድቃሉ። በተጨማሪም `main` ከ2026-08-24 ጀምሮ አልተዘመነም፤
> ሥራው በ108 የጎን ቅርንጫፎች ላይ ተበትኗል።
>
> **በቁጥጥር ስር የሚደረግ የሙከራ ስርጭት (pilot)** — አንድ ትምህርት ቤት፣ በኩባንያው የሚተዳደር
> አገልጋይ፣ በፍቃድ ቁጥጥር ላይ ሳይመረኮድ — ከ`ROADMAP.md` እቃ 1–4 በኋላ ተቀባይነት አለው።
> **የንግድ ልቀት ግን አይደለም።**

**Findings:** 30 total — **5 Critical · 11 High · 12 Medium · 2 Low** (29 CONFIRMED, 1 CODE-ONLY).
**Licence/Control-Center cases:** 38 executed → 22 PASS · 9 FAIL · 2 PARTIAL · 5 NOT TESTED.

---

## 2. Completion — the numbers behind the percentages

Rule applied: per **feature**, Done = 1, Partial = 0.5, Broken/Missing = 0, divided by the
assessed features. **Not-tested features are excluded from the percentage and shown
separately** — nothing is guessed into a score.

| Item | Count | Note |
|---|---|---|
| Features listed | **131** | 15 modules, feature × role detail in `FEATURE_MATRIX.md` |
| Done (D) | 37 | executed end-to-end |
| Partial (P) | 47 | works but incomplete / UI unverified |
| Broken (B) | 13 | executed and failed |
| Missing (M) | 7 | capability absent |
| **Not tested (T)** | **27** | listed in `NOT_TESTED.md`, excluded from the score |
| Assessed | 104 | 131 − 27 |
| **Overall completion** | **58.2 %** | (37 + 0.5×47) / 104 = 60.5 / 104 |

| Module | Completion | D | P | B | M | untested |
|---|---|---|---|---|---|---|
| Academic | **71 %** | 3 | 4 | 0 | 0 | 3 |
| Finance | **68 %** | 5 | 5 | 0 | 1 | 2 |
| Authentication & access | **64 %** | 3 | 3 | 1 | 0 | 2 |
| HR | **62 %** | 1 | 3 | 0 | 0 | 2 |
| Licensing & Control Center | **59 %** | 9 | 1 | 6 | 0 | 1 |
| Localisation | **58 %** | 2 | 3 | 0 | 1 | 0 |
| Students | **58 %** | 4 | 6 | 0 | 2 | 2 |
| Mobile app | **50 %** | 1 | 1 | 0 | 1 | 2 |
| Communications | **50 %** | 0 | 3 | 0 | 0 | 1 |
| Cafeteria | **50 %** | 0 | 3 | 0 | 0 | 1 |
| Inventory | **50 %** | 0 | 4 | 0 | 0 | 1 |
| Library | **50 %** | 0 | 3 | 0 | 0 | 2 |
| Code quality | **61 %** | 4 | 3 | 2 | 0 | 0 |
| Operations | **44 %** | 3 | 1 | 4 | 0 | 2 |
| Clinic | **17 %** | 0 | 1 | 0 | 2 | 0 |
| Parent portal | **83 %** | 2 | 1 | 0 | 0 | 3 |
| Student portal | **50 %** | 0 | 2 | 0 | 0 | 3 |

በአማርኛ ማስታወሻ፦ ከተዘረዘሩት 131 ባህሪያት ውስጥ 37 ሙሉ በሙሉ ተሠርተዋል፣ 47 በከፊል፣ 12
ተሰብረዋል፣ 7 አልተሠሩም፤ **27 አልተመረመሩም** (ከውጤቱ ተገልለዋል)። አጠቃላይ ውጤት **58.2%** ነው።
በዚህ ውስጥ "በከፊል" የተባሉት የጀርባ አገልግሎት መስራታቸው የተረጋገጠ ግን በውስጥ ገጽ (UI) ያልተፈተነ
ነው፤ "አልተመረመሩም" የተባሉት በዚህ አካባቢ ስለማይቻሉ እንጂ የማይሠሩ ማለት አይደለም።

**Test suites actually executed (base commit):** backend **1397/1399**, licence server
**46/46**, Control Center **247/253**, frontend **295/295** vitest + `tsc` clean +
**12 ESLint errors**, mobile **438/438** + `tsc` clean, migrations `upgrade head` clean on an
empty Postgres (54 migrations).

**Licensing cases:** 38 executed cases → **22 PASS · 9 FAIL · 2 PARTIAL · 5 NOT TESTED**
(`LICENSING.md` §3). Remote suspend from the Control Center, remote release, and "CC offline
→ school keeps working" all **PASS**; the CC's own heartbeat endpoint is unauthenticated
(`SEC-06`).

---

## 3. Top 10 blockers

| # | ID | Severity | Blocker | One-line evidence |
|---|---|---|---|---|
| 1 | LIC-01 | Critical | One MAIN licence key activates unlimited machines | second DB + second server-id → `initialize-main` **201** again |
| 2 | OPS-01 | Critical | Restoring any `pg_dump` backup fails | `psql: unrecognized option '--no-owner'` (500) |
| 3 | OPS-02 | Critical | Backups never succeed out of the box | `POST /backups` 500; `backups/status healthy:false, last_success_at:null` |
| 4 | LIC-02 | Critical | Expired licence keeps accepting writes | `valid:true` **and** `is_expired:true`, `POST /students` → 201 |
| 5 | LIC-03 | Critical | Revoke is irreversible; no supported recovery | `reactivate` → "cannot be reactivated"; fixed only by DB surgery |
| 6 | LIC-04 | High | Reactivate leaves the school read-only for up to 30 min | stale Redis `license:status` (TTL 1800 s) |
| 7 | LIC-05 | High | Heartbeats silently dropped (wrong path) | school posts `/public/schools/heartbeat`, server serves `/heartbeat` → 404 |
| 8 | UI-01 | High | Tigrinya missing; Amharic on 23 % of pages | 0 / 251 pages with `ti:`; 58 / 251 with `am:` |
| 9 | DATA-01 | High | No national ID column; no photo upload | model has `photo_url` only; 0 upload endpoints in 441 operations |
| 10 | P1 | High | No releasable base exists | `main` stale since 2026-08-24; 108 branches; 3 competing `i18n.ts` |

Also high and blocking specific promises: **OPS-05** (health/metrics/backlog blind because of an
enum mismatch), **SEC-06** (Control Center heartbeat accepts
anonymous, spoofable reports), **OPS-03** (school admin cannot restore own data),
**SEC-04** (14 roles read full student PII), **SEC-03** (MFA lockout, no recovery),
**SEC-01/SEC-02** (vulnerable dependencies incl. the JWT library).

### አስሩ ዋና አግዳሚ ጉዳዮች (Amharic)

1. **አንድ የMAIN ፍቃድ ቁልፍ ወሰን በሌለው መሣሪያ ላይ ይሠራል** — ሁለተኛ አገልጋይ ላይ ተመሳሳይ ቁልፍ
   `201` ተመልሷል።
2. **ማንኛውም የተቀመጠ ምትኬ (backup) መመለስ አይቻልም** — `psql` የማይቀበለውን አማራጭ ስለሚጠቀም።
3. **ምትኬ በነባሪ ሁኔታ ፈጽሞ አይሠራም** — ምስጠራ ቁልፍ ስለሌለ በየሌሊቱ ይወድቃል።
4. **ጊዜው ያለፈበት ፍቃድ አሁንም መረጃ እንዲጻፍ ይፈቅዳል** — `valid:true` እና `is_expired:true` አብረው።
5. **ፍቃድን መሻር (revoke) መመለስ አይቻልም** — የዳታቤዝ ቀዶ ጥገና ያስፈልጋል።
6. **እንደገና ማንቃት (reactivate) ከ30 ደቂቃ በላይ ትምህርት ቤቱ ንባብ-ብቻ ሆኖ ይቆያል።**
7. **የልብ ምት (heartbeat) ወደ መቆጣጠሪያ ማዕከል አይደርስም** — የመንገድ (path) አለመጣጣም 404።
8. **ትግርኛ በምንም ገጽ የለም፤ አማርኛ በ23% ገጾች ብቻ።**
9. **የብሔራዊ መታወቂያ መስክ የለም፤ ፎቶ ማስገቢያ መንገድ የለም።**
10. **ለልቀት የሚያገለግል የተረጋጋ ቅርንጫፍ የለም** — `main` ከነሐሴ ጀምሮ አልተዘመነም፣ 108 ቅርንጫፎች።

---

## 4. What genuinely works (verified, not assumed)

* **Money handling is solid:** idempotent payments (same key → same payment), overpayment
  rejected, and **8 concurrent payments on one invoice produced exactly one payment**.
* **Suspend → read-only works** at the API layer (writes 403, reads 200) across students,
  attendance and import.
* **Clock-rollback protection works** (valid:false + writes blocked + clear message).
* **Offline `.lic` signature verification works:** self-signed and tampered files are
  rejected, and deleting the native `coreval.so` does **not** disable the check.
* **Cross-school isolation for students works:** a foreign student is invisible in lists and
  returns 404 on direct GET/transcript.
* **Bulk student import works** (CSV): dry-run preview, per-row duplicate/invalid reporting,
  MIME and empty-file rejection.
* **Performance is good:** 2 015 students → list 24 ms, dashboard 29 ms, reports 27 ms.
* **Migrations are clean** on an empty database (54) **and on a real upgrade path**: a database
  seeded at `main`'s head (43 migrations) upgraded straight to `b7c9d1e5a2f4` with the data
  intact and the release backend booting against it (`/health` 200). All 10 seeded roles can log
  in; the Control Center frontend has 0 dependency advisories.
* **Both frontends build in production mode**: school `next build --webpack` → 244 static
  pages in 72 s with **0 warnings** (standalone output created); Control Center
  `next build` → 9 routes in 6.5 s.
* **Remote lock from the Control Center works**: CC suspend → school read-only (403);
  release → writes 201; **CC offline → school keeps working** (fail-open).
* **Parent and student portals work and are correctly scoped**: parent sees its own child's
  invoices/attendance and **not** another student's (verified with a decoy invoice and a decoy
  absence); a parent calling a student-only endpoint gets 404; the student portal shows its own
  finance summary and `/students/me`.

---

## 5. Deliverables in `audit-report/`

| File | Contents |
|---|---|
| `SUMMARY.md` | this file — verdict, top 10, completion (EN + AM) |
| `FINDINGS.md` | 28 findings by severity, with ID, evidence label, file:line, repro, fix, effort |
| `FEATURE_MATRIX.md` | 125 features × 14 roles, D/P/B/M/T per cell, per-module scores and the arithmetic |
| `LICENSING.md` | flow diagram, 33-case test matrix, holes ranked |
| `BRANCHES.md` | 108-branch inventory, divergence matrix, duplicate blobs, release base + merge order |
| `ROADMAP.md` | 18 ordered fixes, each a ready-to-paste agent prompt, with gates and sequencing |
| `NOT_TESTED.md` | everything not executed, with the reason (and what a follow-up must do first) |
| `PROGRESS.md` | phase checklist used to run/resume the audit |

## 6. Assumptions recorded (per instruction to proceed autonomously)

1. **Release base** = `licence-remote/particle1-2026-12-28` (newest + only branch with
   licensing + independent test evidence). All results are for that commit.
2. **"Done"** requires executed evidence. Code reading alone is `CODE-ONLY`, never Done.
3. **UI was not rendered** (no browser in the sandbox), so UI claims are marked Partial unless
   the underlying API was executed.
4. **Docker is unavailable**, so "build & run from a clean clone" was performed with direct
   service runs on ports 9000/9001/9002 and Postgres 16; this is stated wherever it matters.
5. **Licence tests never weakened a check**; the only DB edits were made on throwaway test
   data, and every bypass was recorded, not exploited for gain.
6. **One machine was emulated, not simulated**: the second school instance had its own
   database and its own `SERVER_ID_FILE` — otherwise LIC-01 would have been a false positive.
