# Current UI Audit

## Overview
The ZENOVA ERP frontend already has a complete role-based navigation model, but the visual system was uneven across dashboards and settings screens. The main issues were inconsistent spacing, card sizing, weak hierarchy, and a few dense settings sections that over-used repeated labels and whitespace.

## Teacher dashboard findings
- KPI cards were being rendered in a loose, visually inconsistent grid rather than a deliberate, content-aware layout.
- `NowTeachingCard` and summary cards were not grouped as a single high-priority overview cluster.
- Longer chart and summary blocks competed for space without explicit column sizing rules.
- The weekly overview area had a mixed card width strategy that caused squeezed content on mid-size screens.

## Settings page findings
- Section cards repeated the same title/description cadence without a stronger hierarchy.
- Inputs sat in long scrollable blocks with limited grouping cues.
- The page did not clearly separate operational settings, appearance settings, and infrastructure actions.
- Visual weight was too flat for an administrative control surface.

## Design system status
- Base token system exists in `frontend/src/app/globals.css`.
- Shared UI primitives in `frontend/src/components/ui/` are already useful and reusable.
- The missing work was primarily layout composition and information grouping, not a wholesale design-system rewrite.
