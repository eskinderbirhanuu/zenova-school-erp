# ZENOVA Mobile — roadmap

## If we only build 10 things

| # | Feature | Role | Why it wins schools | Effort |
|---|---|---|---|---|
| 1 | **ZENOVA Pay card + in-app payment + auto receipt** | Parent | The fee conversation is the #1 pain in Ethiopian schools. A parent who can pay at 21:00 from Telebirr stops arguing at the office. Directly measurable: "fees collected faster by X %". | S–M (mostly exists; polish + flags) |
| 2 | **Gate-scan arrival / absence alert** | Parent | Trust. "Eden arrived 07:52" is a screenshot parents send to other parents — free marketing. Hardware already exists (QR/NFC). | M |
| 3 | **Installment plans with reminders** | Parent + Director | Turns one impossible payment into three possible ones — and gives the director a forecast instead of hope. | L |
| 4 | **Director 17:00 digest in Amharic** | Director | The buyer opens the app daily. Nobody else in the Ethiopian market reports to the director in their own language. | M |
| 5 | **Approvals queue on the phone** | Director | The director's bottleneck today is physically signing paper. Moving it to the phone makes ZENOVA the system of record. | L |
| 6 | **Early-warning list ("students who need help")** | Director | Sells itself: a child is saved before failing. Data mostly exists (`/director/at-risk-students`). | M |
| 7 | **Offline-first attendance + gradebook entry** | Teacher | The school Wi-Fi dies; paper comes back. Offline queued attendance is the only way the attendance number stays real. | M (attendance exists, marks partial) |
| 8 | **Absence notice in 2 taps + talk to school** | Parent → Teacher | Removes phone calls from the teacher's morning and gives the school a record. | S |
| 9 | **Bank-slip upload + finance approval** | Parent + Finance | Many parents still pay at the bank. Without this, ZENOVA is "the app for people who use Chapa". | M |
| 10 | **Four languages + Ethiopian calendar + read-aloud** | All | Reaches parents competitors ignore; a ministry talking point. | S–M |

**Honourable mentions** (build after the ten): Speak-up anonymous safety
report, family wallet with daily limits, pickup authorisation QR, AI assistant
for parents.

## Release 1 — parity, polish, director essentials (≈ 6 weeks)

**Scope**
- Director: pulse hero, alerts, approvals queue, finance snapshot, early-warning
  list (D1–D6).
- Parent: Pay card polish, receipts share, absence notice, arrival card (P1, P5,
  P6-lite, P7).
- Teacher: offline attendance 2.0 with undo, marksheet entry hardening (T2, T3).
- Student: digital ID rotation, due-soon list (S7, S3-read).
- Shared: Data-saver, offline states, "module not included" state, four
  languages complete.

**Dependencies:** new licence flags (`FEATURE_DIRECTOR_ALERTS`, `FEATURE_APPROVALS`,
`FEATURE_FINANCE_SNAPSHOT`, `FEATURE_EARLY_WARNING`); backend endpoints listed in
`BACKEND_GAPS.md` §1; no partner needed.

**Test plan:** pytest per endpoint (permissions + school scoping); `node --test`
for each new screen; Playwright walk-through at 390×844 in am + en; a load check
on the Control Center directory (already measured: 964 req/s, p95 103 ms).

**Risks:** approval actions touch money → audit + two-eyes rule; early-warning
data is sensitive → server-side scoping only.

**Not yet:** installments, slip upload, AI, multi-campus, emergency alert.

## Release 2 — the differentiators (≈ 8 weeks)

**Scope**
- Installment plans + reminders (P3), bank-slip upload + finance approval (P4),
  family wallet limits (P10).
- Gate alerts live (P6), pickup authorisation QR (P11).
- Director digest + broadcast with 4-language preview (D10, D9).
- Teacher homework create/submit + class message templates (T4, T6).
- Student Speak-up (S12), wallet pre-order (S8).
- Parent AI assistant, read-only from own data (P12).

**Dependencies:** SMS provider decision (see `OPEN_DECISIONS.md`), push relay
(one app, many schools — `docs/ai-notes/mobile-v2/BACKEND_GAPS.md`), translation
service for broadcast, payment providers already behind flags.

**Test plan:** end-to-end payment with a real Telebirr sandbox charge; a
"double-tap pay" test; an SMS-cost test (count messages per event); a
four-language review pass with native speakers (`docs/i18n/REVIEW_*.csv`).

**Risks:** SMS cost per school; translation quality for om/ti; fraud on slips.

**Not yet:** national-exam practice, transport, clinic, multi-campus.

## Release 3 — the ecosystem (quarter 3+)

- Transport module (bus ETA, pickup/drop events), clinic visits (P-level),
  library reservations, national-exam practice for Grade 8/10/12, teacher
  resource library, marketplace of partners with strict "Sponsored" rules,
  multi-campus owner dashboard, admissions/online application, certificates.

**Dependencies:** content partnerships (exam papers), bus hardware, a partner
policy (owner decision), owner-level data model.

**Risks:** scope creep; every module must be sellable on its own or it should
not be built.

## Already shipped (context for the reader)

On `mobile-v2/capy-2027-01-01`: floating pill tab bar for parent/student/teacher,
data-saver, announcements in the notification inbox, teacher marks entry scoped
to their sections, share-receipt, attendance ring, parent quick actions,
Control Center load-test harness. Release APK 2.0.0 (versionCode 3) built.
