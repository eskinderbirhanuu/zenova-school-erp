# FINDINGS

| # | Finding | State |
|---|---------|-------|
| 1 | `zenova-org.service` on S is enabled but fails on every boot (`/home/p/deploy-org` no longer exists) — harmless to the running stacks, but it shows a red unit | NOT FIXED (needs sudo on S) |
| 2 | School stack has no boot unit (`zenova-school.service` template exists in `deploy/systemd`, but the deployed dir is `/home/p/zenova-1.1.0` with two compose files) | PARTIAL — containers do restart by themselves (`unless-stopped`), unit still to be installed on S |
| 3 | No break-glass CLI existed on the school server to reset an admin password | FIXED — `backend/scripts/reset_admin_password.py` (used today) |
| 4 | U had no watchdog timer; a failed stack would stay down until reboot | FIXED — `zenova-watchdog.sh` + timer installed on U and scheduled every 2 minutes |
| 5 | arena branch gained a large security audit (A-01..A-25) after the 2026-12-25 merge | PENDING — trial merge shows 35 conflicted files |
| 6 | Control Center had no usable login for the owner (password + TOTP lost) | FIXED — password reset, MFA cleared, handover file on U |
| 7 | School admin login refused | FIXED — password reset, MFA cleared, handover file on S |
