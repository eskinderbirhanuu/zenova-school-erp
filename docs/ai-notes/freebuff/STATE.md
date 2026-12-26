# Freebuff STATE — 2026-12-26 (P1 licence fixes)

Folder: `C:/Users/john/Pictures/ZENOVA-audit`, branch `feature/round3-real-school`.
U = `john@192.168.1.240` (CC + licence server), S = `p@192.168.1.6` (school), W = 192.168.1.5.
SSH via `-F .ssh-config.local` (git-ignored). Report: `docs/PROVE_IT_REPORT.md` §8.

## Done
- 4 P1 findings fixed in 3 commits: `8f422c3` (write lock), `006bb74` (status API no key + live
  status), `c064ab4` (CC API/UI masked keys + audit redaction on write/read).
- Fresh re-run on `PI-FIX-2026-12-25` (customer 9 / licence 9, stack on S): `setup-roles` 11/11,
  `matrix` 43/43, `post` 7/7, `cleanup-p1` 4/4. Pre-fix evidence in `matrix-before-fix/`.
- Cleanup: S stack down -v, `~/zenova-pi-test` + `~/p1-src` removed; customer 9 inactive, licence 9
  revoked (no DELETE API). Existing stacks on U/S untouched and healthy.
- CC admin creds re-enrolled 2026-12-26 (CLI reset password + MFA); new creds only in untracked
  `tmp/prove-it/cc_admin_creds.json`.

## Next 3 actions
1. Push `feature/round3-real-school` (no force); report branch + last commit.
2. User: run `scripts/prove-it/setup-w-names-and-ca.ps1` as Administrator (hosts + root CA on W).
3. User: install always-on on U/S and reboot: `scripts/prove-it/always-on/{u,s}-always-on.sh`.

## Open problems
- Reboot proof: BLOCKED (no elevation on W; S sudo password).
- Offline grace when CC is down: code path exists, not verified live.
- W DNS/trust store: not changed by agent (script provided).
- Remaining P2/P3: no licence DELETE API, CC detail lacks features view, install.sh fullchain mode.
