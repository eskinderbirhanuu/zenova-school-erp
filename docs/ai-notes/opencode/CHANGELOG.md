# CHANGELOG.md â€” opencode lane

Format: date+time (Africa/Addis_Ababa) Â· model Â· files Â· what Â· why Â· tested Â· commit

- 2026-12-25 Â· deepseek-v4.1-flash-free Â· docs/ai-notes/opencode/{RULES,STATE,DECISIONS,HANDOFF,PROJECT_MAP,LICENSE_FLOW,CHANGELOG,SKILLS_LOG}.md Â· Phase 0 setup: rules/state/map/license flow from code (targeted greps + line ranges) Â· needed for context-safe handoff across router models Â· reviewed code only Â· commit <phase0>
- 2026-12-25 Â· deepseek-v4.1-flash-free Â· scripts/opencode/verify.sh + TEST_EVIDENCE/baseline_summary.md Â· verify script (branch, alembic-head, ruff on changed py, secret scan, license suites) + baseline Â· why: one-screen PASS/FAIL before changes Â· tested: verify.sh GREEN (8 PASS / 0 FAIL); full-suite baseline: backend 975 pass/5 fail/5 skip, license-server 38 pass, CC 114 pass/2 fail (all pre-existing) Â· commit <phase0>

- 2026-12-25 · deepseek-v4.1-flash-free · .opencode/skills/{audit-context-building,constant-time-analysis,property-based-testing} + docs/ai-notes/opencode/skills-digest/*.md + SKILLS_LOG.md · 3 skills downloaded from trailofbits/skills @ c8b88217 (CC-BY-SA-4.0), reviewed (docs-only, no scripts/URLs), digested =15 lines · why: master prompt §8 · tested: manual review + grep scan · commit <skills>

- 2026-12-25 · deepseek-v4.1-flash-free · .gitignore + docs/ai-notes/opencode/{DECISIONS,STATE}.md · SSH identity discovery on W's /24: confirmed U at LAN address via john@john + zenova-u-* containers; project-local ssh config + pinned known_hosts (git-ignored) · why: IPs are not identities; old IP unreachable · tested: ssh BatchMode identity output · commit <id>
