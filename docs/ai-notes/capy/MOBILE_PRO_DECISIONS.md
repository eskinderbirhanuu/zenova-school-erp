# Mobile pro 2026 — decision log

Reverse-chronological. Each entry: what was chosen, why, and how it can be undone.

## D-002 — A mid-session licence refusal is a typed error, not a sign-out
The school backend refuses writes when the licence no longer covers the school:
`403` with detail `View only mode: ...` (`backend/app/core/auth_deps.py:101`).
Until now the app turned that into a generic `ApiError`, so screens showed
"something went wrong" and the user was stuck.

Chosen: `SchoolLockedError` (extends `ApiError`, `code: "LICENCE_LOCKED"`, keeps
the server's own text in `.detail`), thrown by `apiGet` and by the write path
(`apiSend`) when the response is `403` **and** the detail matches `/view only mode/i`.
Everything else keeps its previous contract: a GET error message stays
`Request failed (<status>)` (five existing screen tests depend on that text), and
an ordinary permission `403` stays a plain `ApiError` — the licence gate is never
inferred from the status code alone, because the app does not decide licence
state, only reports what the server said.

Undo: delete `SchoolLockedError`, `VIEW_ONLY`, `toApiError` and
`src/services/api-lock.test.ts`; restore the two `throw new ApiError(...)` lines.

## D-001 — 2026 palette values, same token role names
The design package (`docs/design/mobile-2026/`) fixes a neutral ink/blue palette.
Its values were written into the two existing palettes in
`mobile-app/src/theme/tokens.ts`, keeping every role name so no screen or test
had to change: light canvas `#F3F5F9` / accent `#1D5FE0`, dark canvas `#0A0E15`
/ surface `#131925` / elevated `#1A2231` / accent `#5B9BFF`.

Dark `textSubtle` and `placeholder` were set to `#8895A8` rather than the
design's `#7C8899`: the design value measured 4.43:1 on the elevated surface and
the repo's own contrast test (WCAG 2.2 AA, 4.5:1) rejected it at 4.43. Raising it
three steps keeps the design's intent and passes the rule.

Undo: `git revert` this commit; role names are unchanged, so nothing else moves.
