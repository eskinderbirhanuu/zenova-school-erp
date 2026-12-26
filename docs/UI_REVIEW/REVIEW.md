# UI review — arena work (2026-12-26)

Verdicts use KEEP (accept), FIX (accept only after the named fix), DROP (do not integrate).

## Delivered files

| File | Verdict | Why |
|---|---|---|
| `design/s1-login.html` | KEEP as reference only | Good calm split layout, tokens for light/dark/glass, labels, error/licence/MFA/offline states, reduced-motion rule. Not ported: `docs/design/DECISIONS.md` says auth-page changes wait for explicit owner approval; it also loads Google Fonts from a CDN and contains fake demo credentials (`Demo-Pass-2026`, `+251 911 245 087`). |
| `design/s2-app-shell.html` | KEEP as reference only | Matches the brief's grouped sidebar, top bar, command palette, mobile tabs. Demo HTML uses a CDN font link and fake data; real shell already has its own theme engine and role-aware nav. Useful as a design target, not production code. |
| `design/s3-director-dashboard.html` | KEEP as reference only | Strong hierarchy (attendance, fees against target, attention list, enrolment chart, teacher attendance, events, announcement composer) and real skeleton/toast states. Demo values are fake (`ETB 4,812,500`, `94.2%`, `58 students`); no API mapping yet; CDN font link. Needs API mapping in `BACKLOG.md` before a port. |
| `docs/design/UI_UX_BRIEF.md` | KEEP | Design rules and S1–S12 request list. It is documentation only; phrases like "Google fonts only" apply to the static design files, not production (production must bundle fonts locally). |
| `docs/design/DECISIONS.md` | KEEP | Records that S1 is reference only until auth approval; matches the safest choice. |
| `docs/CC_PREMIUM_UI.md` | KEEP (with code commits) | Plan and owner decision for the super-admin/CC console chrome and print-light rules. |
| `frontend/src/app/globals.css` (from `8b78a19`, `4f52bc6`) | FIX then KEEP | Adds audience `--tier-*` tokens and dark `.org-sidebar` chrome tokens, print-light `!important` rule, and hides CC chrome on print. Checked for conflict with the merged theme engine; print rule must never alter screen themes. |
| `frontend/src/components/layout/role-layout.tsx` (from `8b78a19`, `4f52bc6`) | KEEP | Adds/removes `org-console` body class while the CC shell mounts, for print hiding only. Screen theme follows the user's theme. |
| `frontend/src/app/(super-admin)/super-admin/card-print/page.tsx` (from `8b78a19`) | KEEP | Card-design tier tiles use tokens and readable local chips; presentation only, no API or permission change. |
| `frontend/src/lib/runtime-config.ts` (from `8b78a19`) | KEEP | Default API base changes from `http://localhost:8000/api/v1` to same-origin `/api/v1`; browser code must not call localhost; env override is unchanged. |
| `frontend/src/app/(admin)/admin/telegram/page.tsx` (from `ee4e122`) | KEEP | Copy correction only (Telegram linking status). No logic change. |
| `docs/CC_PREMIUM_UI.md`, `docs/design/*` | KEEP | Documentation. |

## Security review of the demo HTML (untrusted external design chat)

| Check | Result |
|---|---|
| External scripts, trackers, analytics, remote images | None found. |
| Remote fonts | **FAIL for production**: all three HTML files link `fonts.googleapis.com` / `fonts.gstatic.com`. Demo reference only; production must bundle Noto Sans Ethiopic + Inter locally. |
| `eval`, `new Function`, `document.write`, hidden iframes, WebSocket, `fetch` | None found. |
| Inline event handlers / form actions to unknown URLs | No `action=`; inline `<script>` only drives language/theme/device/state demo toggles. Never execute design scripts. |
| Obfuscated/base64 blobs, clipboard/keylogger code, hard-coded real keys | None found. Fake values only (`ZNV-0142`, fake phone, fake password). |
| `localStorage` of tokens/secrets | None in the three HTML files. |
| Sensitive real data | None; all names, phone numbers, amounts and IDs are synthetic demo data. |

## Design quality and fit

- Restrained palette (one green brand colour, neutral surfaces, semantic states), 4/8 spacing,
  token-driven radii, focus-visible rings, `prefers-reduced-motion`, Amharic translations and
  360/768/1280 preview toggles are present in the demo files.
- Gaps: only S1–S3 of S1–S12 were delivered; no student digital card, ID print preview, parent,
  finance, teacher, operations, Control Center (S12) or settings design exists in Git. S3 shows
  money as plain text (needs `tabular-nums`), and some demo data has no backend source.
- Production frontend already has the merged theme engine (Auto/Light/Dark/High contrast + presets),
  bilingual labels, tabular numerals, and real-data dashboards; no fake dashboard values are added.

## Backend/security commits on the arena branch

DROP for this task: all backend, migration, auth, license and deployment commits after `de1a255`
are outside the hard "frontend presentation only" boundary. Recorded for other tools in
`BACKLOG.md` / handoff.

## Later arena design commits (second fetch, `70e03f7..de4bf8b`)

| File | Verdict | Why |
|---|---|---|
| `design/s4-student-profile.html` | KEEP as reference only | Demo HTML, synthetic data, Google Fonts CDN link; no scripts/fetch/eval/iframes. See `REVIEW_ADDENDUM.md`. |
| `design/s5-id-print-preview.html` | KEEP as reference only | School ID print preview demo; same checks. |
| `design/s6-student-registration.html` | KEEP as reference only | Registration wizard demo; same checks. |

## How the commits were applied

- `8b78a19` and `4f52bc6` were based on an older `globals.css` than the merged theme engine on
  `merge/arena-uiux`, so a plain cherry-pick conflicted. Their **net final effect** was re-applied
  by hand on the merged files in one commit (`f41b60e`), with the same intent: only `.org-sidebar`
  (CC chrome) is dark, page content follows the user's theme, print is always light, `--tier-*`
  tokens exist in `:root`, the card-print page uses tier tokens, and `body.org-console` is set
  only while the CC shell is mounted.
- `runtime-config.ts`: the merged base already had `DEFAULT_URL = "/api/v1"` (same behaviour as
  `8b78a19`), only the comment differed, so the file was left unchanged.
- `ee4e122`: cherry-picked onto this branch as `ce3e2cf`; `docs/CHANGELOG.md` conflicted and was
  resolved by keeping the branch's entries and adding only the arena "Unreleased" section
  (the "Card PDF" bullet was dropped because that backend fix is not in this branch).
