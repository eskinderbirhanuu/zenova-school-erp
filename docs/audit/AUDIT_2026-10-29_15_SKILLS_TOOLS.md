# Phase 14 — Skills & Tools Evaluation (2026-10-29)

**Scope:** account skills available to agents + project tooling. Zero-change: evaluation and recommendations only. No skill installed, no tool added.

## 1. Account skills inventory (as presented this session)

| Skill | Relevance to ZENOVA | Verdict / recommendation |
|---|---|---|
| `github-code-review` | PR review swarms for the 229-dirty-file working tree when user is ready to land changes | Useful at implementation stage; not for audit-only |
| `github-multi-repo` | Single-repo reality — not applicable | Skip |
| `github-project-management` | Findings register → GitHub issues during remediation | Useful post-audit |
| `github-release-management` | Versioned releases (SemVer + changelog exist); APK release signing flow | Useful for next release cut |
| `github-workflow-automation` | CI (`.github/workflows/ci.yml`, `backend-ci.yml`, `e2e.yml`) tuning | Useful for adding pip-audit/npm-audit jobs (SEC-2) |
| `sparc-methodology` | Structured spec→build flow for the sync-engine project (biggest gap) | Recommend for Stage 6 kickoff |
| `swarm-advanced` / `stream-chain` | Multi-agent orchestration; not needed for this audit chain | Optional |
| `browser` / `agent-browser` | UI walkthroughs (used historically via Playwright) | Useful in verification stage |
| `frontend-design` / `web-design-guidelines` / `shadcn-ui` / `minimalist-ui` / `canvas-design` | UI hardening phases (a11y findings A11Y-1..5) | Use `web-design-guidelines` for the a11y pass |
| `api-design-principles` / `backend-patterns` / `mcp-builder` | General reference; `api-design-principles` supports the pagination-envelope unification (API-1) | Reference only |
| `vercel-react-native-skills` | Mobile performance work (list virtualization in rosters) | Use in mobile hardening |
| `skill-creator` / `find-skills` | Meta-tooling | Not needed |

## 2. Project tooling (verified present)

| Tool | State | Note |
|---|---|---|
| pytest + repo test suite | RUNS (this session — see 14 for result) | `--timeout` plugin NOT installed (my first run errored; rerun without it) |
| vitest (16 files) | RUNS (this session) | |
| Playwright (E2E, 9 specs) | Installed, NOT executed this stage — requires running stack + seeds; zero-change pass did not bring one up | Prior validated 28/28 and CI 32/32 on record |
| Alembic | Healthy chain (1 head) | parse verified |
| Docker/compose files | Present, validated historically | not run this stage |
| graphify | `graphify-out/graph.json` present; **CLI not available** in this environment; `wiki/index.md` absent | Recommend installing CLI for codebase Q&A at implementation stage |
| tsc | Clean as of 2026-10-10 (0 errors whole-tree) | not re-run this stage (build-level check not needed for zero-change audit) |

## 3. Tooling gaps (recommendations, no installs performed)

1. **pytest-timeout** absent — CI relies on workflow timeouts only; add plugin to dev deps (avoid hangs).
2. **pip-audit / npm audit** not configured in CI — supply-chain blind spot (SEC-2).
3. **axe (jest-axe/Playwright)** absent — a11y testing blind spot (A11Y-1).
4. **graphify CLI** — install for implementation-phase codebase navigation.
5. **Secret scanning (gitleaks)** — add to CI pre-push (cheap, high value).

## 4. Skill usage compliance

No account skill was invoked this audit chain (read-only source inspection + native tools sufficed); this report evaluates them per mandate §14 without using state-changing ones.
