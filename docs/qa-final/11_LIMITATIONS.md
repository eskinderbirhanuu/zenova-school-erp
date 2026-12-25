# Phase 11 — What this QA pass did **not** verify

Honest boundary list. Nothing here was silently skipped; each item says why and what would
close it.

## Tenancy and isolation

- **One school only.** `zenova_prod` holds a single school (`E2E-ACAD`), so cross-tenant
  IDOR (school A reading school B's rows) could not be attempted. What *was* verified is
  intra-school ownership: PARENT gets 403 on `/students`, sees only its two linked
  students' invoices, and the two deliberately unlinked "privacy probe" students
  (DSTU0003/DSTU0004) never appear in parent responses.
- **Cross-role escalation** was tested as "role X can/cannot reach endpoint Y", not as
  "user A tampers with user B's ids inside an allowed endpoint". The latter needs multiple
  users per role and a scripted id-swap suite.

## Features that need hardware, windows or external services

- **Attendance positive path** (bulk mark / QR scan / NFC tap): marking is only allowed
  08:00–10:00 server time and the endpoints are POSTs. Not exercised in this read-only
  phase; the mechanism is covered by backend tests and by
  `deploy/e2e-verify.sh --open-attendance-window`.
- **NFC**: needs a physical card reader; no hardware here.
- **FCM push**: `FEATURE_PUSH` is off and no device token exists. The mobile app's push
  registration path is untested on this host.
- **Payment gateways** (Chapa, Telebirr): `FEATURE_CHAPA` is off and no gateway sandbox
  credentials are configured; only cash/bank payment recording is represented in the data.
- **Email/SMS**: ZENOVA is offline-first for recovery by design; nothing was sent.
- **Licence server round-trip**: the stack runs with local licence verification. Cloud
  verify/heartbeat/suspend propagation was not re-tested in this pass.

## Coverage shape

- **Browser**: Chromium only, one viewport, one machine. No Firefox/Safari, no mobile
  layout pass, no accessibility or Lighthouse audit.
- **Routes**: 234 admin-space + 126 portal routes from the build output. Dynamic `[id]`
  routes (student detail, invoice detail, report-card viewer, etc.) were not opened because
  they need real entity ids; they are reachable in the UI and compile in the build.
- **API**: the contract sweep covers the 148 parameterless GETs. Parameterised and
  mutating endpoints are covered only by the backend suite and by earlier functional
  passes, not re-executed here.
- **Load/performance**: single-request timings on a laptop, no concurrency, no profiling.
- **Regressions**: the backend suite is the gate (see report 12); the frontend has vitest
  unit tests and Playwright specs that were **not** re-run in this pass.

## Environment caveats

- The stack runs images tagged `:qa` built on this machine; they were not pushed to a
  registry, and `ZENOVA_VERSION` in `deploy/.env.vps` is what keeps the running stack on
  the fixed build.
- The QA-only `127.0.0.1:8080` listener and its nginx server block are removed again as the
  last step of this pass; the production entry point stays `https://<host>` on 443.
- Demo data carries one known artefact: `INV-2025-00002` has a seeded opening balance with
  no matching payment row (report 06). It is fixture drift, not a product bug.
- Two RBAC questions are open because they are policy, not code: REGISTRAR holding
  `audit.view` (which also unlocks finance reads) and HR being unable to list payroll runs
  (report 05, F1/F2).
