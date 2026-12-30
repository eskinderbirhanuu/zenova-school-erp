# BRANCHES — inventory, divergence and merge plan

Audit branch: `arena/1b90da18-zenova-school-erp` (based on `main` @ `3fb6063`).
Raw data: `/tmp/audit/branch_inventory.tsv`, `/tmp/audit/cluster.txt` (regenerate with §7).

> **Method caveat (read before trusting numbers).** The audit clone is **shallow
> (depth = 1 per branch)**, so (a) ancestry/merge-base questions cannot be answered
> reliably and (b) the `git show --stat` "N files changed" column is **inflated**,
> because a shallow commit has no parent to diff against. All cross-branch counts below
> come from `git diff --name-only A B | wc -l` over two full trees (reliable). `main`
> is fully fetched, so `origin/main:<path>` lookups are exact.

## 1. Headline numbers

| Metric | Value |
|---|---|
| Remote branches | **108** |
| `main` tip | `3fb6063` — **2026-08-24** (4 months stale) |
| Newest feature branch | `licence-remote/particle1-2026-12-28` — **2026-12-29** |
| Branches that rewrite the whole tree | **~95** of 108 (the `capy/i18n-*` chains) |
| Alembic migrations on `main` | 43 |
| Alembic migrations on 2026-12-26+ branches | **54** (11 never merged to `main`) |
| Distinct `frontend/src/lib/i18n.ts` blob versions | **3** (`13fa0073`, `65e729c6`, `a87f5d43`) |
| Distinct `heartbeat_service.py` versions | **3** (`57bf55e9` licensing, `7d4216a0` most branches, `b9b7e762` main) |
| Files differing `integration/2026-12-26` ↔ `licence-remote` | **170** |
| Files differing `licence-remote` ↔ `capy/portals-i18n` | **344** |
| Files differing `capy/portals-i18n` ↔ `feature/ui-integration` | **462** |
| Files differing `mobile-ui/freebuff` ↔ `feature/round3-real-school` | **462** |

**Nothing has been merged into `main` since August.** Everything shown to the customer
lives on side branches. On its own this is a release blocker: `main` lacks
`backend/app/licensing/coreval.so`, `frontend/src/lib/i18n.ts`, and 11 migrations.

## 2. Branch families (purpose reconstructed from commit subjects)

### 2.1 `main` — stale baseline

`3fb6063` "feat: two-IP architecture design + complete project analysis" (2026-08-24).
Has `license_crypto.py` and the Control-Center `partners.py` heartbeat receiver, but
**no** `coreval.so`, **no** `i18n.ts`, **no** remote-suspend migration.

### 2.2 Licensing / two-machine work

| Branch | Tip | Files-diff vs base | Purpose |
|---|---|---|---|
| `licence-remote/particle1-2026-12-28` | 2026-12-29 | 0 (chosen base) | Newest complete licensing work: remote verify/suspend, `coreval.so`, TPM, `.lic` handling |
| `review/particle1-2026-12-27` | 2026-12-27 | 172 | Review of particle1 (docs + fixes) |
| `feature/two-machine-license-test` | 2026-12-20 | 997 | Two-machine licensing experiment |
| `feature/round3-real-school` | 2026-12-26 | 426 | "Real school" round-3 feature work |

`licence-remote` diverges from the `integration` lineage in exactly the licensing files:
`heartbeat_service.py` is `57bf55e9` here vs `7d4216a0` on `integration`, `capy/*`,
`freebuff/*`, `mobile-ui/*`. **The heartbeat code the licensing tests exercised is not the
heartbeat code on the integration/UI branches.** Confirmed live in FINDINGS `LIC-05`.

### 2.3 Review / integration / deploy

| Branch | Tip | Files-diff vs base | Purpose |
|---|---|---|---|
| `integration/2026-12-26` | 2026-12-27 | 170 | Integration candidate of the 26 Dec wave |
| `feature/ui-integration-2026-12-26` | 2026-12-27 | 298 | UI integration pass |
| `arena/27e7c7b8-zenova-school-erp` | 2026-12-27 | 169 | Prior Arena review: findings + review report |
| `arena/849b259d-zenova-school-erp` | 2026-12-26 | — | App-shell chrome ported to design tokens, EN/Amharic labels |
| `freebuff/deploy-2026-12-27` | 2026-12-28 | 224 | Deployment packaging |
| `mobile-ui/freebuff-2026-12-29` | 2026-12-29 | 144 | Mobile UI work (shares `i18n.ts` blob `65e729c6` with `licence-remote`) |

### 2.4 i18n machine-gun: `capy/*` (≈95 branches)

Two waves, each branch = "am/om (or ti) for the next N pages", every one rewriting
≈1 790–1 872 files:

* **Wave 1 — Amharic + Afaan Oromoo, ≈54 branches:** `capy/i18n-a … z`, `aa … az`,
  `ba … cc`, plus `capy/i18n-aw` ("Afaan Oromoo for the mobile app"),
  `capy/portals-i18n-2026-12-27`.
* **Wave 2 — Tigrinya, ≈37 branches:** `capy/i18n-ti-01 … ti-36`, `capy/i18n-ti-mobile`,
  and the Control-Center Tigrinya commits (`cc am/om`, e.g. `capy/i18n-ca … cc`).

Sizes are near-identical (1 868–1 872 files) because **each branch is a cumulative
snapshot of the whole tree**, not a scoped change. Consequences:

1. They cannot be reviewed as diffs — each pair differs by 340–560 files (§1).
2. They share the same two blob conflicts: `i18n.ts` and `heartbeat_service.py`.
3. Merging them serially is a conflict storm: 37 Tigrinya branches × ~1 800 files,
   all rewriting the same page files.
4. **The Tigrinya work is absent from the base this audit tested** — 0 of 251 pages in
   `licence-remote` contain a `ti:` dictionary (FINDINGS `UI-01`).

## 3. Duplicates and lost fixes

| Item | Divergence | Risk |
|---|---|---|
| `i18n.ts` | 3 blobs (`13fa0073`, `65e729c6`, `a87f5d43`) | Whichever base wins, 2/3 of the i18n plumbing is discarded and pages break |
| `heartbeat_service.py` | `57bf55e9` vs `7d4216a0` vs `b9b7e762` | Licensing tests ran against `57bf55e9`; deploying `integration` ships different heartbeat logic |
| Remote-suspend migration | licensing branches (54) vs `main` (43) | An "upgrade" from `main` silently lacks suspend columns |
| `coreval.so` | present on all Dec branches, **absent on `main`** | Shipping `main` ships licensing without its anti-tamper module |
| Card / NFC / corporate work | `feature/ui-integration` (462 files from `capy/portals`) | Cannot be merged after the i18n chain without conflicts in the same files |
| Review documents | `arena/27e7c7b8`, `arena/849b259d`, `review/particle1` | Three doc sets, none merged; the next reviewer redoes the work |

**Fixes lost by choosing one branch blindly**

* `integration` → lose `licence-remote` licensing hardening (heartbeat + `.lic` changes).
* `licence-remote` → lose `integration`'s UI/portal work and `mobile-ui` fixes.
* `capy/i18n-ti-36` → lose all licensing work (344–1 120 files away from every other head).
* `main` → lose all work from 2026-09 … 2026-12.

## 4. Recommended release base

**Base: `licence-remote/particle1-2026-12-28` (`54cc921`).**

Evidence:

1. Newest (2026-12-29) and the only branch with the full licensing stack
   (`coreval.so`, `.lic` validation, TPM, remote verify/suspend, 54 migrations).
2. **This audit ran the whole product on it**: backend 1397/1399 tests, license-server
   46/46, Control Center 247/253, frontend tsc clean + 295/295 vitest, `alembic upgrade
   head` clean on empty Postgres, all role logins, finance payment race, licence
   lifecycle, backup/restore. No other branch has this evidence.
3. It carries `mobile-ui`'s `i18n.ts` blob (`65e729c6`) — same lineage as the mobile app,
   which removes one of the three i18n conflicts.

**Merge order** (small batches, gate each on the P2 commands in `ROADMAP.md`):

```
1. licence-remote/particle1-2026-12-28        -> release branch (freeze)
2. review/particle1-2026-12-27                (docs)          expect doc-only diffs
3. arena/27e7c7b8-zenova-school-erp           (review docs)   expect doc-only diffs
4. mobile-ui/freebuff-2026-12-29              (same i18n blob) resolve partial pages
5. integration/2026-12-26                     (170 files)     resolve heartbeat_service.py
6. feature/ui-integration-2026-12-26          (298 files)     resolve i18n.ts
7. freebuff/deploy-2026-12-27                 (deploy)        keep deploy scripts only
8. capy/portals-i18n-2026-12-27               (i18n base)     take ONE i18n lineage
9. i18n waves                                 squash, do NOT merge 95 branches
```

**Do not merge the 95 `capy/i18n-*` branches individually.** Squash one representative per
wave (`capy/portals-i18n-2026-12-27` for am/om; `capy/i18n-ti-36` + `capy/i18n-ti-mobile`
for Tigrinya), diff the *result* against the base, and port the missing page dictionaries
as a single reviewable commit.

## 5. Detect conflicts before merging (never mutate product branches)

```bash
BASE=origin/licence-remote/particle1-2026-12-28
for b in review/particle1-2026-12-27 mobile-ui/freebuff-2026-12-29 \
         integration/2026-12-26 feature/ui-integration-2026-12-26; do
  echo "== $b"
  git merge-tree $(git merge-base $BASE origin/$b) $BASE origin/$b | grep -c '^<<<<<<<'
done
```

`merge-tree` writes nothing to the working tree — this audit must not mutate product branches.

## 6. Verdict for P1

* **Fragmentation is severe:** 108 branches, 95 whole-tree i18n snapshots, 4 months of
  unmerged work, 3 competing `i18n.ts` implementations.
* The customer is being shown a tree that no branch owner can rebuild predictably.
* Only `licence-remote` has independent test evidence. Use it as the release base, merge
  in the §4 order, and **stop creating one branch per translated page**.
* Ancestry questions ("is this branch descended from `integration`?") remain
  **NOT TESTED** — the shallow clone cannot answer them (see `NOT_TESTED.md`).

## 7. Regenerating this inventory

```bash
cd <clone> && git fetch --all --depth=1
git for-each-ref --format='%(refname:short)' refs/remotes/origin | grep -v HEAD > /tmp/branches.txt
while read b; do
  printf '%s\t%s|%s\n' "${b#origin/}" \
    "$(git log -1 --format=%cI "$b")" "$(git log -1 --format='%an: %s' "$b")"
done < /tmp/branches.txt > /tmp/audit/branch_inventory.tsv
# pairwise divergence (reliable; never use --stat on a shallow clone)
for a in $BASES; do for b in $BASES; do
  printf '%s ' "$(git diff --name-only $a $b | wc -l)"; done; echo "$a"; done
```
