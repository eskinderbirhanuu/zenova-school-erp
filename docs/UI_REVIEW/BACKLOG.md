# UI backlog — not connected / not delivered (2026-12-26)

## Not delivered by arena branch

- S4 student profile + digital card, S5 ID card print preview, S6 registration wizard — reference
  HTML imported in this branch (`design/`), NOT ported to production. S5 still needs CR80
  bleed/safe guides, missing-photo block and reprint audit reason checked against the brief before
  a port; S4/S6 need real API mapping.
- S7–S8 parent screens/fees, S9 teacher, S10 registrar + finance, S11 operations modules,
  S12 Control Center console, S13 settings — no design files in Git; nothing to port yet.
- S12 Control Center needs a real design against `control-center/frontend` routes and the masked
  licence-key rules (never show a raw key; key shown once on issue only).
- Fonts in the current school frontend: verify bundled Amharic coverage in the built image and
  keep Google Fonts out of production.

## S2/S3 design fields with no confirmed API mapping

- S3 "Attendance today" school-wide percent, "Fees collected vs target" with target, enrolment
  4-month trend, teacher attendance 7-day bars, "Coming up" events, announcement composer send
  state. Map to existing `director/dashboard` hooks before a port; show "not connected" until then.
- S2 command palette global search (Ctrl+K), school switcher, saved views, mention that these need
  existing endpoints/role checks.

## Accessibility and tests still to add

- Playwright screenshot smoke tests at 360/768/1280 in light/dark and EN/AM for key pages, plus
  axe checks (the merged line's QA report says its matrix was blocked by sandbox network; this
  Windows machine has system Chrome/Edge, so run them here next).
- Lighthouse >= 90 on key pages (throttled mobile).
- Amharic text never clipped; verify with long names on real pages.

## Other tools' work (not merged here)

- Arena branch commits after `de1a255` include backend security fixes (A-01..A-25, F-01..F-09),
  lockfile/Next 16 updates and Dockerfile changes. They are outside this frontend-presentation task
  and are not part of this branch.
