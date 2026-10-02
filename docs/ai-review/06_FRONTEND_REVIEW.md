# Frontend Review

## Structure
The Next.js app has 233 `page.tsx` files, route-group layouts for roles, shared UI primitives, dashboard widgets, Axios service methods, TanStack Query hooks, and client/server route protection in `src/proxy.ts` and `src/config/roles.ts`.

## Strengths
- Shared dashboard shell/widgets and reusable UI components exist.
- Axios uses credentials, CSRF header propagation, refresh-on-401, and redirect handling.
- Route groups and role-aware navigation make major workflows discoverable.
- Loading/error/empty components and PWA/mobile-oriented features are present.

## Confirmed Issues
- **P2 TEST-002:** `npm run type-check` reports dashboard errors: missing `DashboardShell.widgets`, missing `QuickActionsWidget.widgetId`, undefined `Button`, and undefined student-dashboard variables.
- **P2 TEST-002:** Vitest workers timed out on Windows before collecting either dashboard test file.
- **P1 FE-001:** `financeService.payroll` calls `/payroll`; `walletTransactions` calls `/wallet/transactions`, while the reviewed service/API documentation identifies different backend paths.
- The route guard is role-cookie based and therefore cannot establish object-level authorization; backend authorization remains mandatory.

## UX/Accessibility
Radix UI primitives, labels, loading states, and responsive route groups are used. A complete page-by-page accessibility, keyboard, mobile layout, and visual audit is **UNVERIFIED — requires runtime verification**.

## Recommendations
Make API types generated or contract-tested, repair type errors, add service mock tests for every route, use a stable Vitest Windows/CI configuration, and test unauthorized/expired-session/403/429 states. Consolidate role capabilities with backend permissions while retaining server enforcement.
