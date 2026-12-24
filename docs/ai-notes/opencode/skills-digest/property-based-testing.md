# property-based-testing (digest)
- Source: https://github.com/trailofbits/skills @ c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5
- Path: plugins/property-based-testing/skills/property-based-testing/ · License: CC-BY-SA-4.0
- Reviewed: SKILL.md only (docs-only, no scripts; references/*.md with patterns).
- Use when tests should cover a whole input domain rather than hand-picked examples (encoders/decoders, validators, parsers, canonicalizers).
- Property catalog: roundtrip, inverse, oracle, idempotence, invariant, easy-to-verify, commutativity, associativity, identity.
- Strength order: no crash → type preservation → invariant → idempotence → roundtrip/oracle. Assert the strongest supported property.
- Two failure modes of a property test: tautology (restates the implementation) and vacuity (assume() filters everything).
- No dependency addition by us: Hypothesis may already be installed — check before using; do NOT add libs without user (dependency decision belongs to user).
- Used for: Phase 1 token encode/decode + signature tamper property tests if Hypothesis is available.
