# Review addendum — later arena commits (2026-12-26, second fetch)

The arena branch moved again during the session: `70e03f7..de4bf8b`.

| Commit | Subject | Files | Verdict | Why |
|---|---|---|---|---|
| `ab9376d` | design(S4): student profile and digital school card, one HTML file | `design/s4-student-profile.html` (465 lines, 34,444 B) | KEEP as reference only | Demo HTML with synthetic data and a Google Fonts CDN link (`fonts.googleapis.com`, `fonts.gstatic.com`). No external scripts, `fetch`, `eval`, `new Function`, `iframe` or remote images found. Not ported to production; needs API mapping before any port. |
| `a78650b` | design(S5): student ID print preview, one HTML file | `design/s5-id-print-preview.html` (527 lines, 38,167 B) | KEEP as reference only | Same checks as S4; school ID layout for CR80 print preview. Needs mapping to the real card-print/student data before any port. |
| `de4bf8b` | design(S6): student registration wizard, one HTML file | `design/s6-student-registration.html` (620 lines, 48,461 B) | KEEP as reference only | Same checks as S4; wizard demo with fake data and CDN fonts. |

Other arena work after `de1a255` that touches `control-center/` (not merged — outside the
"frontend presentation only" boundary):

| Commit | Subject | Verdict | Why |
|---|---|---|---|
| `0acf592` | security: F-08 images no longer bake in per-install secrets or data | DROP | Container/image change, not presentation. |
| `6547bac` | security: A-01 control-center backend dependency CVEs | DROP | Backend dependency change. |
| `583008f` | security(F-09): non-root container user for license-server and control-center images | DROP | Image/container security change. |
| `e5d3982` | security(A-24, owner-approved): control-center frontend lockfile, Next 16 | DROP | Dependency/framework upgrade, not presentation; needs its own test round. |
| `6312559` | security(A-15 follow-up): docs gating everywhere, production templates | DROP | Security/config docs and templates. |

Result: there is **no new Control Center UI presentation change** in the arena work that fits the
hard boundary, so U's Control Center images are unchanged.
