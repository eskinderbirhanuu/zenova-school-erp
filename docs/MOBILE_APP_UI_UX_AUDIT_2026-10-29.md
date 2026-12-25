# Mobile App UI/UX Audit — 2026-10-29

## Summary

Applied a focused visual and interaction pass to the React Native mobile app. The update uses the existing semantic design tokens rather than introducing a new visual system: neutral, scheme-aware surfaces form the reading canvas; school branding remains on primary actions and selected navigation; text uses the contrast-aware foreground for its background.

The mobile design-token audit reports **0 findings**, the app and test TypeScript checks pass, and all **434 unit tests pass**. No emulator/device visual review, screen-reader pass, or production Expo export was run as part of this change.

## Scope and findings

Reviewed the school-selection and sign-in paths, MFA, home and portal shells, parent/student/teacher views, notifications, security settings, QR scan header, and the staff dashboard.

### Applied changes

- **Consistent reading surfaces and dark-mode behavior:** switched school selection, login, MFA, staff login, home, and shared portal content to the semantic canvas/surface tokens. The staff dashboard retains its dark brand header, and the update-required screen retains its branded backdrop because its message is already on an opaque card.
- **School-brand contrast:** kept brand colors on sign-in, MFA, payment, sign-out, notification selection, and QR actions; paired dynamic brand fills with `SchoolTheme.primaryText`. Updated shared theme aliases for the existing accent-surface, warning-surface, strong-border, and input-border roles.
- **Portal readability:** updated the shared portal header, back action, loading/error/retry states, freshness badge, and card surfaces for the neutral canvas. Parent, student, teacher, and notifications segmented controls now use semantic selected/inactive treatments instead of white-on-brand assumptions.
- **Teacher controls and feedback:** restyled connection status, sync notice, filters, attendance modes, and status chips for the card surface. Kept the existing mark/fix feedback behavior and used scheme-aware text on primary attendance actions.
- **Payment and security actions:** used the matching foreground on primary and danger fills in parent payment and MFA controls, including the backup-code completion path.
- **Forms and smaller screens:** increased input-outline contrast using the semantic input-border role, and made school selection content scrollable with the searchable results virtualized in the screen-level list.
- **Long staff-school lists:** changed the staff dashboard's school drill-down to `FlatList` with stable keys and per-row cards so larger school lists remain virtualized.
- **Touch feedback:** added a shared pressed opacity state for static-style `TapPressable` controls. Existing per-control pressed callbacks remain in place and are not overwritten.
- **QR scanner:** retained the dark camera controls and changed the header title/action to contrast against the neutral screen surface.

## Files changed

- `mobile-app/src/components/PartnerTicker.tsx`
- `mobile-app/src/components/PortalScreen.tsx`
- `mobile-app/src/components/ui/pressable.tsx`
- `mobile-app/src/screens/HomeScreen.tsx`
- `mobile-app/src/screens/LoginScreen.tsx`
- `mobile-app/src/screens/MFAScreen.tsx`
- `mobile-app/src/screens/NotificationsScreen.tsx`
- `mobile-app/src/screens/ParentPortal.tsx`
- `mobile-app/src/screens/QrScanScreen.tsx`
- `mobile-app/src/screens/SchoolSelectScreen.tsx`
- `mobile-app/src/screens/SecurityScreen.tsx`
- `mobile-app/src/screens/StaffDashboardScreen.tsx`
- `mobile-app/src/screens/StaffLoginScreen.tsx`
- `mobile-app/src/screens/StudentPortal.tsx`
- `mobile-app/src/screens/TeacherPortal.tsx`
- `mobile-app/src/services/staffModel.ts`
- `mobile-app/src/theme/colors.ts`
- `docs/MOBILE_APP_UI_UX_AUDIT_2026-10-29.md`
- `docs/README.md`

Existing working-tree changes to the staff entry, security retry/error handling, teacher attendance feedback, and localization were preserved; this pass did not rewrite those flows. Freshness-age strings remain the existing compact English abbreviations (`just now`, `Xm`, `Xh`) and were not changed.

## Verification

| Check | Result |
|---|---|
| `npm run typecheck` | Passed |
| `npm run typecheck:tests` | Passed |
| `npm test` | **434 passed, 0 failed** |
| `node scripts/audit-design.mjs` | **0 findings** across all audited rules |

## Not validated on-device

- Light/dark screenshots at small phone sizes and landscape orientation
- Dynamic Type / large font scaling and Amharic text wrapping
- VoiceOver and TalkBack focus order, selected-state announcements, and touch exploration
- Keyboard behavior on physical iOS and Android devices while searching and scrolling results
- Actual pressed-state appearance and scrolling performance on older devices

These remain manual release checks; the passing static audit and unit tests do not replace device accessibility or visual verification.
