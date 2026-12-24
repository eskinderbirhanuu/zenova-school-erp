# SKILLS_LOG.md — opencode lane (max 3 per stage; reviewed before use; digest in skills-digest/)

Repo: https://github.com/trailofbits/skills  ·  commit c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5  ·  license CC-BY-SA-4.0
Installed into: `.opencode/skills/<name>/` (inside worktree only). Docs-only (no scripts/URLs/commands found by scan).

| # | skill | path | reviewed | digest | used for |
|---|---|---|---|---|---|
| 1 | audit-context-building | plugins/audit-context-building/skills/audit-context-building/ | SKILL.md + file list; docs-only; allowed-tools read-only | skills-digest/audit-context-building.md | Phase 0 map, Phase 1/2 license-path review |
| 2 | constant-time-analysis | plugins/constant-time-analysis/skills/constant-time-analysis/ | SKILL.md; docs-only; analyzer script NOT shipped (guidance use only) | skills-digest/constant-time-analysis.md | Phase 1 crypto test design, Phase 3 CC security |
| 3 | property-based-testing | plugins/property-based-testing/skills/property-based-testing/ | SKILL.md; docs-only; no scripts | skills-digest/property-based-testing.md | Phase 1 token tamper/roundtrip property tests (only if Hypothesis already present) |

Rejected: none downloaded-and-rejected this stage. No skill reads secrets, calls unknown URLs, or overrides rules.
