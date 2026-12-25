# 00 — Audit Index (Stage A: inspect, test, document, plan)

**Audit date:** 2026-10-25
**Auditor:** automated inspection agent (read-only)
**Repository:** `C:/Users/john/Pictures/ZENOVA`
**Branch:** `feature/mobile-design-audit-cleanup`
**Version file:** `VERSION` = `1.0.0`

> **Stage A only.** No application source file, configuration, migration, dependency or
> behaviour was modified. The only files created by this audit are the reports in
> `docs/audit/`. Pre-existing uncommitted work in the working tree (113 entries at audit
> start) was left untouched.

---

## 1. Scope

| Area | In scope | Notes |
|---|---|---|
| School ERP backend (`backend/`) | Yes | 56 endpoint modules, 59 service modules, 90 model modules, 50 migrations |
| School ERP frontend (`frontend/`) | Yes | 244 `page.tsx` routes, 85 components, 5 hooks |
| Mobile app (`mobile-app/`, Expo/React Native) | Yes (source + unit suite) | 288 unit tests executed |
| Control Center (`control-center/`) | Yes | backend executed, frontend inspected structurally |
| License Server (`license-server/`) | Yes | 27 tests executed |
| Deployment (`deploy/`, `k8s/`, `nginx/`, `ci/`) | Partly | Inspected for configuration/security only; **no deployment performed** |
| Documentation (`docs/`, 527 tracked files) | Partly | Requirement extraction only; not line-by-line proofread |

Out of scope by instruction: modifying code, running migrations, starting/reconfiguring
services, publishing, destructive operations, using production data.

---

## 2. Overall progress

| Metric | Value |
|---|---|
| Project-owned files discovered (tracked) | 1 663 (backend 426, frontend 476, mobile-app 97, control-center 78, license-server 29, deploy 26, scripts 12, docs 527, k8s 10, ci 5, nginx 1) |
| Files read in full | 123 |
| Files inspected via targeted analysis (AST scans, greps, windows) | 596 |
| Files not inspected | Remainder of `docs/` (≈500 files), `zenova-docs/`, `presentation/`, `release/`, `school-erp/`, `graphify-out/`, `home/` |
| Files excluded | `node_modules/`, `.venv*`, `__pycache__`, `.next`, `graphify-out` caches, `*.tar`, `*.zip`, `*.so`, `*.dll`, `*.obj` (generated/binary) |
| Test suites executed | 6 (backend 715, frontend 138, mobile 288, CC 97, LS 27, frontend wiring audit 1) |
| Test suites not executed | Playwright E2E (needs Docker stack), mobile E2E (needs live stack), frontend production build |
| Findings verified (CONFIRMED) | 22 |
| Findings at HIGH CONFIDENCE (runtime reproduction unavailable) | 2 |
| Findings SUSPECTED / REQUIREMENTS UNCLEAR | 0 (all leads resolved into the two classes above) |
| Re-verification round (2026-10-26) | Every suite re-run from a clean shell: backend **715 passed**, frontend **138 passed (18 files)**, mobile **288 passed**, license-server **27 passed**, wiring audit **258 call sites / 0 mismatches** — all confirmed. Control Center was **97 passed** on one run and **96 passed + 1 failed** on the next (ZEN-004 flake). Route counts restated as **426 total = 424 HTTP + 2 WebSocket**, **377 authenticated**, **47 HTTP public (+2 WS = 49)**, **10** licensed-feature routes. The shadowing proof was re-run independently: of **291** static routes exactly **3** are unreachable (`students/export-excel`→`get_student`, `licenses/device-changes`→`get_license`, `teachers/me`→`update_teacher`), and the single CC test passes in isolation, confirming order/timing dependence |

**Honest coverage statement:** this audit is *comprehensive on structure and on
machine-checkable invariants* (route table, route resolution, tenant-filter heuristics,
frontend↔backend path wiring, form-control attribute coverage, executed test suites) and
*sampled on page-by-page UX review* (≈35 of 244 routes read closely). It is **not** a
line-by-line review of all 1 663 files, and no runtime browser walkthrough of the deployed
UI was performed. Every report marks what was and was not verified.

---

## 3. Report index

| # | Report | Content |
|---|---|---|
| 00 | `00_AUDIT_INDEX.md` | This file: scope, progress, index, limitations |
| 01 | `01_PROJECT_AND_REQUIREMENTS.md` | Real structure, stack, intended architecture, requirement conflicts |
| 02 | `02_FRONTEND_UI_UX_AUDIT.md` | Route inventory, state handling, a11y, responsive, visual/interaction findings |
| 03 | `03_FORMS_AND_INPUT_TEST_MATRIX.md` | Every form page, control-level attribute coverage, test matrix, execution status |
| 04 | `04_BACKEND_API_INTEGRATION.md` | 424-route inventory, contract checks, shadowed routes, error handling |
| 05 | `05_DATABASE_AND_TENANT_ISOLATION.md` | Models, constraints, migrations, tenant-scoping evidence |
| 06 | `06_SECURITY_AND_PERMISSIONS.md` | Public surface, authN/authZ, cookies/CSRF, secrets, dependency risk |
| 07 | `07_FEATURE_AND_END_TO_END_TESTS.md` | Feature-by-feature status, verified vs unverified flows |
| 08 | `08_LICENSE_CONTROL_CENTER_OFFLINE.md` | License lifecycle, grace, heartbeat, CC, offline behaviour |
| 09 | `09_BUG_REGISTER.md` | ZEN-001 … ZEN-021 with severity, confidence, evidence, fix, verification |
| 10 | `10_IMPLEMENTATION_PLAN.md` | Phased, dependency-aware task plan for the implementation agent |
| 11 | `11_TEST_AND_COVERAGE_SUMMARY.md` | Exact commands, exit codes, observed results, coverage limits |
| 12 | `12_NEXT_AI_HANDOFF.md` | Handoff: what to do first, what not to touch, reporting rules |

Prior (older) audit material exists in this directory and at repo root
(`docs/audit/01_PROJECT_STRUCTURE.md`, `LOCAL_CODEBASE_AUDIT.md`, `docs/SECURITY_AUDIT_2026-10-12.md`,
`BUG_REPORT.md`, …). Those reports are **dated** (some July 2026, some September 2026) and were
used only as leads — every finding in this series was re-established against current code.

---

## 4. Headline verified results

1. **715 backend tests pass**, **138 frontend unit tests pass**, **288 mobile unit tests pass**,
   **27 license-server tests pass**, `tsc --noEmit` clean in `frontend/` and `mobile-app/`.
2. **1 control-center test fails** in the full run while passing in isolation — root-caused to
   a missing tiebreaker in audit-log ordering (ZEN-004), not to the feature under test.
3. **Three API routes are unreachable** because a parameterised route is declared before them
   (ZEN-001, ZEN-002, ZEN-003). One of them is the student Excel export used by two live pages;
   another is the whole Device Changes feature.
4. **Frontend→backend API wiring is clean** (258 call sites, 0 unresolved) and **mobile→backend
   wiring is clean** (30 call sites, 0 unresolved) — measured, not assumed.
5. The documented **"local staff become view-only outside the school network"** control is
   implemented but **never wired to a route** (ZEN-007).

---

## 5. Limitations and next steps

- No Docker daemon was available in the audit environment, so the Playwright E2E suites
  (`frontend/e2e`, 10 spec files), the mobile E2E suites, and the deploy self-verification
  were **not executed**. No claim of end-to-end health is made anywhere in these reports.
- No browser was driven against a running deployment. Visual/responsive verdicts are
  **source-level** (class usage, layout composition) and are labelled as such.
- No performance measurement was performed. No benchmark is claimed.
- The next step is `10_IMPLEMENTATION_PLAN.md` → Phase 0 (baseline + guard tests), then
  Phase 1 (ZEN-001/002/004), which are small, additive, and high value.
