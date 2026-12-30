# LOG — licence-remote (particle1)

- 2026-12-28: gathered repo state; fetched all branches; created worktree
  `C:/Users/john/zenova-lr-particle1` from `origin/capy/portals-i18n-2026-12-27`.
- Cherry-picked 7 review fixes (b1eb691, 7e97c73, ee3151f, 100c79d, 7de6505,
  313bc93, 11cd7fc). Conflicts: `frontend/src/lib/runtime-config.ts` +
  its ws test (kept the behaviour test from the capy line, applied the same
  absolutize logic), `control-center/frontend/Dockerfile` (kept both the
  NEXT_PUBLIC_API_URL ARG and the public/ copy comment).
- Backend suite: 1385 passed, 5 skipped, 2 errors →
  both errors = `control-center/backend/app/database.py` missing `text`
  import; fixed.
- CC backend suite: 197 passed (pre Phase 2).
- Implemented the public licence front door (Caddyfile.public, tunnel
  example, compose services, names.env, dnsmasq split-horizon).
- Installed cloudflared on U, started the front-door container and a quick
  tunnel, verified from W: ping 200, admin/UI/unknown paths 404, unsigned
  school-verify refused, headers present. Evidence saved.
- Implemented Phase 2 backend: encrypted key copy, reveal endpoint with
  password re-entry + audit, team allow-list; UI Reveal/Copy with clipboard
  fallback; 10 new tests; CC suite now 207 passed; CC tsc clean.
