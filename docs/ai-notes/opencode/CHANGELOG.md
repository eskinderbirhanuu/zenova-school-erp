# CHANGELOG.md — opencode lane

Format: date+time (Africa/Addis_Ababa) · model · files · what · why · tested · commit

- 2026-12-25 · deepseek-v4.1-flash-free · docs/ai-notes/opencode/{RULES,STATE,DECISIONS,HANDOFF,PROJECT_MAP,LICENSE_FLOW,CHANGELOG,SKILLS_LOG}.md · Phase 0 setup: rules/state/map/license flow from code (targeted greps + line ranges) · needed for context-safe handoff across router models · reviewed code only · commit <phase0>
- 2026-12-25 · deepseek-v4.1-flash-free · scripts/opencode/verify.sh + TEST_EVIDENCE/baseline_summary.md · verify script (branch, alembic-head, ruff on changed py, secret scan, license suites) + baseline · why: one-screen PASS/FAIL before changes · tested: verify.sh GREEN (8 PASS / 0 FAIL); full-suite baseline: backend 975 pass/5 fail/5 skip, license-server 38 pass, CC 114 pass/2 fail (all pre-existing) · commit <phase0>
