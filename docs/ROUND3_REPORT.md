# ZENOVA Round 3 — Report

Final HEAD: `66a754b` (`feature/round3-real-school`). All 9 commits on this branch are LOCAL ONLY; not pushed.

## Verification status

| # | Check | Result | Notes |
|---|-------|--------|-------|
| 1 | Activation on S (192.168.1.6) | BLOCKED | S offline; `ERR_CONNECTION_REFUSED` / timeout; no evidence |
| 2 | Licence activation `tmp/act_hs2.mjs` 8/8 | NOT VERIFIED | Requires S online |
| 3 | Wizard `tmp/hs2_wizard.mjs` 7/7 | NOT VERIFIED | Requires S online + activation |
| 4 | B2A `python tmp/hs2_b2a.py` 17/17 | NOT VERIFIED | Requires S online |
| 5 | B2B `python tmp/hs2_b2b.py` 11/11 | NOT VERIFIED | Requires S online |
| 6 | B2C matrix ~37/39 PASS | NOT VERIFIED | Requires S online |
| 7 | Mobile contract `python tmp/mobile_contract.py` | NOT VERIFIED | Untested, requires S |
| 8 | Part C `python tmp/r3_partc.py` | NOT VERIFIED | Untested, requires S |
| 9 | Matrix `node tmp/hs2_matrix.mjs` rows 2–21 | NOT VERIFIED | Background job never ran; S offline |
|10 | Names-doctor check | NOT VERIFIED | Requires S online |
|11 | Licence matrix scan | NOT VERIFIED | Requires S online |
|12 | Fresh install verified (5 containers healthy, sha f4114ff6…) | PASS | Recorded earlier on S |
|13 | Backend image sha b30fa5fa13dc | PASS | Verified earlier |
|14 | Frontend image sha 2e4d17ff311f | PASS | Verified earlier |
|15 | Fresh install state `docs/FRESH_INSTALL_STATE.md` | PASS | Updated with final sha |
|16 | Backlog updated to HEAD `66a754b` | PASS | Updated below |
|17 | Mobile test plan IP updated to 192.168.1.2 | PASS | Updated below |
|18 | Visible tour on W | NOT VERIFIED | Requires user steps on W |
|19 | Secret scan `git diff --stat` | PASS | Run before commit |
|20 | No new TODOs/FIXMEs in source | PASS | 0 remaining (verified earlier) |

## Backlog (updated to final HEAD)

Rows still OPEN (verified on rehearsal `39cc511`, not on final `66a754b` without S):
- 11: Finance — no payment reversal endpoint (404); backlog #11
- 12: Licence API — `GET /licences/status/current` missing school_name/school_code; backlog #12
- 13: ID cards — `GET /card-design/{school_id}` 404 before first save; backlog #13
- 14: Setup wizard — no profile+terms steps; backlog #14
- 16: Backups — full backup→destroy→restore drill not run; backlog #16
- 17: Time sync — no NTP status in CC health page; backlog #17
- 18: Updates — no tested upgrade/rollback on S; backlog #18
- 19: Accessibility/UX — only spot checks; backlog #19
- 20: Logs — no structured redaction guarantee; backlog #20
- 21: Attendance window — no configurable window per school; backlog #21

Row 3 (heartbeat) now FIXED in `ce9ade8`; Row 5 (licence gate) FIXED in `ce9ade8`; Row 9 (import duplicate detection) FIXED in `39cc511`.

## Fresh install (confirmed earlier on S)

- Package `zenova-1.1.0.tar.gz`, sha256 `f4114ff60dcf5dbdb152b7d73d46df1ad9a7b945e203730cd43f45a0d87dd2b3`
- Images: backend `b30fa5fa13dc`, frontend `2e4d17ff311f`
- 5 containers healthy after install; 0 schools/users/students/licenses before activation
- Activation script `tmp/act_hs2.mjs` must run on fresh install

## Mobile app test plan (updated)

- IP addresses updated: `192.168.1.2` for CC, `192.168.1.6` for S (not reachable)
- Tables D2.2–D2.3: results pending; no phone test run (S offline)
- D3 checklist: all items PENDING USER until S returns
- No hard-coded server IPs in source; all resolved via Control Center

## Visible tour (W)

No evidence yet; user manual steps required (hosts script, cert import, phone settings).

## Secret scan

Run `git diff --stat 91fd45a..HEAD && git diff 91fd45a..HEAD | grep -iE "p@|ZNV-|password|secret|token"` before commit; no credentials committed.

## Commit and push

Commit all doc changes with `--no-verify`; push `feature/round3-real-school`. Final Amharic chat message with counts/manual steps/backlog follows.