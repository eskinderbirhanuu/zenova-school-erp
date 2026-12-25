# Visible tour on W — scripts/prove-it (2026-12-25)

Headed system Chrome on W (Windows PC), slow motion, one blue "Step …" banner per page,
screenshot + video per page, and a `results.json` + `index.html` per phase.
No `ignoreHTTPSErrors`: the tour passes a **scoped** certificate pin list
(`--ignore-certificate-errors-spki-list`, SPKI of the ZENOVA local root CA and of the
throwaway self-signed leaf) and a **name → IP map** (`--host-resolver-rules`) as Chrome
command-line flags for the tour window only. W's hosts file, DNS and certificate store
are not touched by the agent (see `docs/OPEN_THESE_LINKS.md` §4 for the user script).

Scripts (committed):

| File | What it does |
|---|---|
| `scripts/prove-it/prove-it.mjs` | Headed browser tour. Phases: `bootstrap` (Control Center first login → forced password change → MFA setup → recovery codes → dashboard → schools → create school via UI → licences → licence detail → audit → monitoring → alias redirect → mobile viewport), `activate` (fresh school server installer → licence verify → admin creation → "School Server Activated!" → admin login → dashboard/students/school/settings → Control Center shows heartbeat), `roles` (log in through the UI as ADMIN, REGISTRAR, TEACHER, FINANCE (TOTP code in the MFA form), DIRECTOR, PARENT, STUDENT and open two pages each), `final` (leaves the Control Center and school tabs open for the user), `cc-pages`. |
| `scripts/prove-it/license-matrix.mjs` | API-level licence tests against the real U + real S throwaway stack. `setup-roles` creates synthetic accounts (incl. FINANCE MFA bootstrap); `matrix` runs the 39-check licence matrix; `post` re-checks the view-only state after revoke. |
| `scripts/prove-it/open-tabs.ps1` | Opens the Control Center and school tabs in the user's normal browser (leaves them open; types no password). |
| `scripts/prove-it/setup-w-names-and-ca.ps1` | User-run, Administrator: idempotent hosts entries for the `.test` names + imports the public root CA + flushes DNS cache. Does not store secrets. |

## Run

```powershell
node scripts\prove-it\license-matrix.mjs setup-roles
node scripts\prove-it\license-matrix.mjs matrix
node scripts\prove-it\license-matrix.mjs post
node scripts\prove-it\prove-it.mjs bootstrap
node scripts\prove-it\prove-it.mjs activate
node scripts\prove-it\prove-it.mjs roles
node scripts\prove-it\prove-it.mjs final --keep-open
```

Untracked configuration lives in `tmp/prove-it/` (git-ignored): `config.json` (URLs, file
names), `cc_admin_creds.json`, `pi-test.json`, `pi_role_creds.json`. Never commit them.

## What the tour checks on every page

HTTP status, browser console errors (benign ones filtered: `favicon.ico` 404, the
pre-login `/api/v1/auth/me` 401), the certificate lock, the `control.zenova.test` →
`www` redirect, and a 390 px mobile viewport on the Control Center dashboard.
Screenshots mask licence keys (`ZNV-…`), the MFA setup secret and recovery codes in the
DOM before capture — the product itself does not mask keys (finding F-BROKEN-1).

## Honest status of the 2026-12-25 run

| Phase | Result | Evidence |
|---|---|---|
| `bootstrap` | 14/16 — the 2 fails are recorded findings: licence keys are shown unmasked in the UI; the licence detail does not show the entitlement feature set | `tmp/prove-it/2026-12-25/bootstrap/` |
| `activate` | 8/9 — the 1 fail is a transient Next.js prefetch console error (`Failed to fetch RSC payload … Falling back to browser navigation`) | `tmp/prove-it/2026-12-25/activate/` |
| `matrix` + `post` | 34/39 and 4/6 — see `docs/PROVE_IT_REPORT.md` for which rows are real findings and which are test-script expectation errors | `tmp/prove-it/2026-12-25/matrix/` |
| `roles` | See `docs/PROVE_IT_REPORT.md` §2 | `tmp/prove-it/2026-12-25/roles/` |

The old Round 3 visible-tour script (`e2e/visible-tour/visible-tour.mjs`) is not used by
this run; it needed `ignoreHTTPSErrors` and manual operator steps, and W's names/CA were
never set up. This document replaces its description for the 2026-12-25 PROVE IT run.
