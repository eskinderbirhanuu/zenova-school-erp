# Freebuff CHANGELOG — 2026-12-25 (PROVE IT)

| Time (EAT) | What | Why | How tested | Commit |
|---|---|---|---|---|
| 14:00–17:30 | New headed browser tour `scripts/prove-it/prove-it.mjs` (phases bootstrap / activate / roles / final) + `open-tabs.ps1` + `setup-w-names-and-ca.ps1` | PROVE IT §2/§3: show the Control Center and school in a real Chrome window on W with per-page evidence | `node scripts/prove-it/prove-it.mjs bootstrap` 14/16 (2 recorded findings); `activate` 8/9 (1 transient RSC console error); `roles` see `docs/PROVE_IT_REPORT.md` | HEAD |
| 14:00–17:30 | New licence matrix `scripts/prove-it/license-matrix.mjs` (`setup-roles`, `matrix`, `post`) | PROVE IT §4: licence lifecycle on real U + real S in a separate throwaway stack `PI-TEST-2026-12-25` | `setup-roles` 11/11; `matrix` 34/39; `post` 4/6 (fails = findings + 2 script-expectation fixes) | HEAD |
| 16:10 | Control Center IP backup: Caddy site `http://192.168.1.240:8080` on U (+ compose port, backups `*.bak-prove-it-20261225`) | PROVE IT §5: an IP URL that works without DNS | From W: `/` 200, `/api/v1/health/live` 200, `/api/v1/health/ready` 200; TLS by name still verifies (`openssl` verify code 0) | HEAD (Caddyfile lives on U, untracked) |
| 16:20 | Always-on scripts `scripts/prove-it/always-on/{u,s}-always-on.sh` | PROVE IT §6: boot unit + watchdog for U and S | `bash -n` syntax OK; NOT installed (UAC approval was cancelled; S sudo needs a password) | HEAD |
| 17:00 | Docs: `docs/PROVE_IT_REPORT.md`, `docs/OPEN_THESE_LINKS.md`, `docs/VISIBLE_TOUR.md` (rewritten), `docs/LICENSE_FLOW.md` (§6 verified/corrections), `.gitignore` (+ `.ssh-config.local`) | Report the truth and the verified facts | reviewed | HEAD |

No product source code was changed in the 2026-12-25 run (findings were documented, not fixed). Product fixes for the P1 findings follow on 2026-12-26.

## 2026-12-26 — P1 licence fixes

| Time (EAT) | What | Why | How tested | Commit |
|---|---|---|---|---|
| 09:30–10:30 | School write lock: `_enforce_licence_write_lock()` in `get_current_user`; `/api/v1/auth/` and `/api/v1/licenses/` exempt; 403 `View only mode: changes are disabled ({reason})` | P1: suspend/revoke/expiry did not stop general school writes | School backend focused tests 51 passed; matrix 5d/6d2/p5 → 403, p6 → 200; test `backend/tests/test_license_p1_fixes.py` | `8f422c3` |
| 09:30–10:30 | School status API: drop `key`; add `valid`, `message`; derive `status` from live cached licence state | P1: `/licenses/status/current` leaked the raw key and showed a stale active row after revoke | `backend/tests/test_license_status_current.py`; matrix 3c/p3 no key, p2b revoked/valid=false | `006bb74` |
| 09:30–10:30 | Control Center key masking: `LicenseMaskedResponse` + `mask_license_key()` on licence responses, UI masking on 4 pages, audit redaction on write and read | P1: raw key shown in CC UI/API and stored/returned in audit log | `control-center/backend/tests/test_license_key_masking.py` 62 passed; images `p1-20261225` deployed; matrix 8b/8c/8d/8e | `c064ab4` |
| 10:00–11:00 | Matrix script: 1c after login with token; new checks 6d2, 8c, 8d, 8e, p2b; re-run on fresh school `PI-FIX-2026-12-25` (customer 9/licence 9) + fresh S stack; cleanup | Prove the P1 fixes on a fresh throwaway stack; keep pre-fix evidence in `matrix-before-fix/` | `setup-roles` 11/11, `matrix` 43/43, `post` 7/7, `cleanup-p1` 4/4 | HEAD (script + docs) |
| 10:30–11:00 | Docs updated (`PROVE_IT_REPORT.md` §3/§7/§8, `LICENSE_FLOW.md` §6/§7, `STATE.md`, this file, `DECISIONS.md`); fresh stack removed; customer 9 inactive; CC admin creds re-enrolled | Record fixes, evidence and cleanup truthfully | reviewed; S fresh stack gone, U/S existing stacks healthy | HEAD (docs) |

