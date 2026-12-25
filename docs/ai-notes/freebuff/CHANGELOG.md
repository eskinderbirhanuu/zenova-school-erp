# Freebuff CHANGELOG — 2026-12-25 (PROVE IT)

| Time (EAT) | What | Why | How tested | Commit |
|---|---|---|---|---|
| 14:00–17:30 | New headed browser tour `scripts/prove-it/prove-it.mjs` (phases bootstrap / activate / roles / final) + `open-tabs.ps1` + `setup-w-names-and-ca.ps1` | PROVE IT §2/§3: show the Control Center and school in a real Chrome window on W with per-page evidence | `node scripts/prove-it/prove-it.mjs bootstrap` 14/16 (2 recorded findings); `activate` 8/9 (1 transient RSC console error); `roles` see `docs/PROVE_IT_REPORT.md` | HEAD |
| 14:00–17:30 | New licence matrix `scripts/prove-it/license-matrix.mjs` (`setup-roles`, `matrix`, `post`) | PROVE IT §4: licence lifecycle on real U + real S in a separate throwaway stack `PI-TEST-2026-12-25` | `setup-roles` 11/11; `matrix` 34/39; `post` 4/6 (fails = findings + 2 script-expectation fixes) | HEAD |
| 16:10 | Control Center IP backup: Caddy site `http://192.168.1.240:8080` on U (+ compose port, backups `*.bak-prove-it-20261225`) | PROVE IT §5: an IP URL that works without DNS | From W: `/` 200, `/api/v1/health/live` 200, `/api/v1/health/ready` 200; TLS by name still verifies (`openssl` verify code 0) | HEAD (Caddyfile lives on U, untracked) |
| 16:20 | Always-on scripts `scripts/prove-it/always-on/{u,s}-always-on.sh` | PROVE IT §6: boot unit + watchdog for U and S | `bash -n` syntax OK; NOT installed (UAC approval was cancelled; S sudo needs a password) | HEAD |
| 17:00 | Docs: `docs/PROVE_IT_REPORT.md`, `docs/OPEN_THESE_LINKS.md`, `docs/VISIBLE_TOUR.md` (rewritten), `docs/LICENSE_FLOW.md` (§6 verified/corrections), `.gitignore` (+ `.ssh-config.local`) | Report the truth and the verified facts | reviewed | HEAD |

No product source code was changed in this round (findings are documented in the report, not fixed).
