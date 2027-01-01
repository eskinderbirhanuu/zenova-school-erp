# AUTOPILOT STATE

Step: 9 — arena security-audit merge is committed, tested and deployed to both machines
Done today: arena merge (d6a249b), Python 3.12 annotation fixes (fa61416), 24 frontend test fixes (7b4a7d7); vitest 290/290; U on security-20261227; S on 1.1.2; heartbeat ok
Branch pushed: integration/2026-12-26 (tip 7b4a7d7)
Next 3 actions:
 1. S and U both on the current images (school 1.1.3 / CC security-20261227); next: watch the next heartbeat window and the CC fleet page
 2. Install the same watchdog on S (needs sudo password -> BLOCKED)
 3. Public name: set PUBLIC_DOMAIN in deploy/names.env when a domain exists -> BLOCKED
Blocked: S sudo password, domain purchase, Cloudflare tokens
