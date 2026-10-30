# Previous Audit Reports — Independent Review

**Scope:** every audit artifact in `docs/audit/` plus the root-level audit reports and the mobile
UI/UX review. Reports were read, not modified.

## 1. Inventory reviewed

| Series | Files | Assessment |
|---|---|---|
| Stage A (`01`–`28`) | 28 numbered reports | Strong evidence discipline; each finding carries file:line. Several statuses are now stale (fixed in the tree). |
| Stage A gap notes (`01`–`25` `*_GAPS.md`) | 24 short files | Useful requirement checklists, low evidentiary value; largely historical. |
| Stage B (`AUDIT_2026-10-29_00`–`17` + `16A`) | 19 files | Coherent package, but its own index overstated completeness until `16A` corrected it. |
| Continuation (`66`–`70`) | 5 files | Highest-quality artifacts: precise citations, explicit limits, measured tests in `70`. |
| 2026-10-26 baseline (`..._00_EXECUTIVE_SUMMARY`, `..._ZERO_BASELINE_AUDIT_INDEX`) | 2 files | Reference **7 reports that were never written** (ZEN-035). Their conclusions have no surviving backing document. |
| Root-level (`SECURITY_AUDIT.md`, `DATABASE_AUDIT.md`, `LICENSE_SYSTEM_AUDIT.md`, `ZENOVA_CONTROL_CENTER_AUDIT.md`, GLM reviews, etc.) | ~20 files | Older (June–August). Useful historical context; many findings since fixed. Not re-litigated individually. |
| `docs/MOBILE_APP_UI_UX_AUDIT_2026-10-29.md` | 1 file | Mobile-only, describes applied changes rather than a zero-change audit. Its 434 mobile test figure was **not** re-executed here. |

## 2. Confirmed accurate (and independently re-verified)

- ZEN-036, ZEN-037, ZEN-038 citations in `67` — all three reproduce exactly.
- `16A` corrections: ZEN-039 withdrawal (all four endpoints exist and are wired), ZEN-002 route order,
  Next.js 16.2.9, TanStack Query `staleTime` 30 s.
- `70`'s migration-chain correction: 50 revisions, **1 root, 1 head**, tuple `down_revisions` explain
  the earlier "3 heads" misreading.
- `70`'s test numbers: backend 836, frontend 205 — reproduced again here with exit 0.

## 3. Stale or contradictory claims found

| Claim in a prior report | Independent finding |
|---|---|
| `27_BUG_REGISTER_ADDENDUM` §3: ZEN-001/002/003 "STILL OPEN" | **Stale.** All three route pairs are correctly ordered in the current tree; a full 293-static-route resolution scan reports **0** shadowed routes. |
| `AUDIT_2026-10-29_16` lists ZEN-039 as a P2 finding | **Withdrawn by `16A`; re-verified withdrawn.** `/payroll-runs` and `/wallet/my/transactions` exist; hooks delegate to them. |
| Stage B index: "38 canonical IDs" | Arithmetic wrong. 27 (001–027) + 6 (030–035) + 3 (036–038) = **36**. 028/029 were never canonical. |
| Stage A discovery: Next.js 15 | **Stale.** `frontend/package.json` declares 16.2.9. |
| "No server-state caching layer" | **False.** TanStack Query is installed and used with a 30 s default. |
| "3 Alembic heads" | **Regex artifact.** One head, one root. |
| Stage B index: all 18 reports complete | **Was untrue when written**; `16A` documented reports 14–17 missing at first check, later created. Now present. |
| `2026-10-26_ZERO_BASELINE_AUDIT_INDEX` §5: 7 reports COMPLETE | **None of those 7 files exist.** ZEN-035 stands; `29_AUDIT_INDEX_MASTER.md` is the trustworthy inventory. |
| Backend test totals drift (715 → 834 → 836) | Explained by added tests between stages; 836 is the measured current total. |
| ZEN-034 "token valid indefinitely" | **Overstated** (already downgraded by `27`). Token is a JWT with server-side expiry; residual issue is only that a rejected verify does not delete it from SecureStore. |

## 4. Structural quality problems in the audit corpus

1. **Duplicate numbering across series.** `ZEN-021`…`ZEN-027` were reused by three documents;
   `27_BUG_REGISTER_ADDENDUM` §2 resolves the collisions. Any future reader must start from `16` /
   `14` rather than from the individual series.
2. **No single machine-readable register.** Statuses live in prose across six files. This package
   consolidates them in `14_FINAL_MASTER_BUG_REGISTER.md`.
3. **Zero-change audits cannot close runtime findings.** Repeated "PARTIALLY COMPLETE" verdicts were
   honest, but they left an unpriced gap: no browser, DB or deployment evidence. This package names
   those blocks per item instead of restating them globally.
4. **Test claims were once unverifiable.** `16A` §6 correctly demanded command/output/exit-code
   records; `70` satisfied that for backend/frontend. This package extends the same standard to the
   Control Center and License Server suites.

## 5. Where this audit disagrees with the prior corpus

- It does **not** accept ZEN-001/002/003 as open on the strength of the 2026-10-26 note.
- It does **not** accept "all 18 reports complete" as evidence of coverage.
- It treats ZEN-005 and ZEN-033 as **fixed**, because the current tree contains startup validation —
  noting that both live in *uncommitted* working-tree changes and would regress on a clean checkout of
  `ee44f8e`.
- It treats ZEN-018 as **closed by product decision**, not as an unfixed defect.

## 6. Uncommitted-work warning (carried forward and re-verified)

Several fixes verified here exist only in the **dirty working tree**, not in `ee44f8e`:
ZEN-005/ZEN-036 mitigation, ZEN-007, ZEN-008, ZEN-011, ZEN-012, ZEN-014, ZEN-015, ZEN-016, ZEN-017,
ZEN-019, ZEN-033, and the ZEN-001/002/003 route ordering. Anyone committing or rebasing must preserve
them; a checkout of the commit alone will reintroduce those findings.
