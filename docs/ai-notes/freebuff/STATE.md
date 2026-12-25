# Freebuff STATE — 2026-12-25 (PROVE IT)

Folder: `C:/Users/john/Pictures/ZENOVA-audit`, branch `feature/round3-real-school`.
U = `john@192.168.1.240` (CC + licence server), S = `p@192.168.1.6` (school), W = 192.168.1.5.
SSH via `-F .ssh-config.local` (git-ignored). Report: `docs/PROVE_IT_REPORT.md`.

## Current step
- Proof run finished: CC tour 14/16, activation tour 8/9, licence matrix 34/39 + post 4/6,
  roles tour (see report), CC IP backup `http://192.168.1.240:8080` works.
- Findings (not fixed): keys unmasked in CC UI; feature set not shown; no general view-only
  lock after revoke; school status API returns raw key; audit log stores key; no licence DELETE.

## Next 3 actions
1. User: run `scripts/prove-it/setup-w-names-and-ca.ps1` as Administrator (hosts + root CA on W).
2. User: install always-on on U/S and reboot: `scripts/prove-it/always-on/{u,s}-always-on.sh`
   (UAC approval was cancelled; S sudo needs the password). Then check the stack returns.
3. Cleanup: PI-TEST stack removed on S; customer 8 + revoked licence 8 remain in CC DB
   (no licence DELETE API) and customer is set inactive.

## Open problems
- Reboot proof: BLOCKED (no elevation on W; S sudo password).
- Offline grace when CC is down: code path exists, not verified live (revoked licence at end).
- W DNS/trust store: not changed by agent (script provided).
