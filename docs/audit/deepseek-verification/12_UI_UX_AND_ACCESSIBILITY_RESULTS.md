# UI/UX and Accessibility Results

**No browser session was run.** Everything below is either a measured source scan or a test result;
nothing is a visual judgement. Contrast, spacing and rendering quality are **NOT ASSESSED**.

## 1. Measured accessibility state (244-page corpus)

| Metric | Value | Meaning |
|---|---|---|
| Controls with no `id`, `aria-label`, `aria-labelledby` or spread props | **255 in 78 files** | Screen readers cannot name them |
| `<label>` elements with no `htmlFor` | **117** | Clicking the label does not focus the field |
| `aria-invalid` usages | **1** | Validation errors are not programmatically attached |
| `aria-live` regions in `components/dashboard` + `components/ui` | **2** | Async updates are mostly silent |
| `type="email"` inputs | **21** | Mobile keyboards/autofill correct |
| Rendered-DOM a11y tests (axe/jest-axe) | **0** | No automated rendered check |
| Static label-association tests | **1 suite**, 12 screens, 48 assertions | Passes; does not cover the 78 files above |

Per the prior register, the twelve screened pages are clean. The backlog is concentrated in legacy and
secondary modules (corporate card-design, inventory purchases, legacy timetable editor).

## 2. Accessibility findings status

| ID | Verdict | Note |
|---|---|---|
| A11Y-1 (no axe) | **OPEN** | Adding `@axe-core/playwright` would cover rendered pages the static scan cannot. |
| A11Y-2 (placeholder-as-label) | **OPEN (partial)** | Legacy pages still rely on placeholders. |
| A11Y-3 (no `aria-live` on async feedback) | **OPEN** | 2 live regions total. |
| A11Y-4 (MFA backup-codes dialog focus) | **OPEN** | No focus trap in `mfa-flow.tsx`; dialog can lose focus to the page behind. |
| A11Y-5 (contrast) | **NOT ASSESSED** | Requires rendered pixels. |
| ZEN-009 (label association) | **PARTIAL** | 12 screens enforced; 255 residual controls measured. |

## 3. UX/design observations from source

- A shared dashboard widget system exists (14 components + `DashboardShell` + registry), so the migrated
  dashboards are structurally consistent; the `(legacy)` group duplicates workflows with a different UI.
- Loading/empty/error states exist in the shared widgets; coverage in legacy pages is inconsistent.
- Form validation feedback is server-driven; there is no client-side schema layer (FORM-2), so errors
  arrive after a round trip.
- The mobile layer has a themed design system with WCAG-checked button text; the **web** palette has not
  been contrast-audited.

## 4. What would be needed to make UI statements

A disposable seeded stack, a browser driver, and a per-role walkthrough. That was explicitly out of scope
for this run (no live server started). Until then, this report deliberately stops at measurable markup and
test evidence.
