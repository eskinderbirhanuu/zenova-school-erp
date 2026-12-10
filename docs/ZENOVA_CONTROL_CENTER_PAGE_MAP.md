# ZENOVA Control Center — Page Map

**Date:** 2026-10-03 · **Scope:** `control-center/frontend` (Next.js 14 App Router, port 3001) · **Status legend:** PASS / FAIL / FIXED AND VERIFIED / PARTIALLY VERIFIED / BLOCKED / UNVERIFIED / NOT APPLICABLE

## Overall verdict: FIXED AND VERIFIED (tsc --noEmit exit 0; `npm run build` exit 0, 9 routes)

## Shell & layout

| File | Role | Status |
|---|---|---|
| [src/app/layout.tsx](../control-center/frontend/src/app/layout.tsx) | Root layout wrapping `<Providers>{children}</Providers>` | FIXED AND VERIFIED |
| [src/app/components/Providers.tsx](../control-center/frontend/src/app/components/Providers.tsx) | Toast + confirm context providers | FIXED AND VERIFIED |
| [src/app/components/AppShell.tsx](../control-center/frontend/src/app/components/AppShell.tsx) | Client shell; `useAuth` token check → `router.replace('/')` when unauthenticated | FIXED AND VERIFIED |
| [src/app/components/LoginScreen.tsx](../control-center/frontend/src/app/components/LoginScreen.tsx) | Design-system login screen | FIXED AND VERIFIED |
| [src/app/components/Sidebar.tsx](../control-center/frontend/src/app/components/Sidebar.tsx) / [Header.tsx](../control-center/frontend/src/app/components/Header.tsx) | Navigation chrome | FIXED AND VERIFIED |

## Routes (all export ONLY default — Next.js requirement)

| Route | File | Contents | Status |
|---|---|---|---|
| `/` (dashboard) | [src/app/page.tsx](../control-center/frontend/src/app/page.tsx) | StatCards + service-health + demo status + audit feed | FIXED AND VERIFIED |
| `/customers` | [src/app/customers/page.tsx](../control-center/frontend/src/app/customers/page.tsx) | DataTable, deduped via `SchoolFormFields`, `ConfirmModal` delete, `toggleActive` — **no extra named exports** | FIXED AND VERIFIED |
| `/customers/[id]` | [src/app/customers/[id]/page.tsx](../control-center/frontend/src/app/customers/[id]/page.tsx) | Customer detail + licenses | FIXED AND VERIFIED |
| `/licenses` | [src/app/licenses/page.tsx](../control-center/frontend/src/app/licenses/page.tsx) | DataTable + lifecycle actions (activate/suspend/revoke/renew) | FIXED AND VERIFIED |
| `/licenses/[id]` | [src/app/licenses/[id]/page.tsx](../control-center/frontend/src/app/licenses/[id]/page.tsx) | License detail | FIXED AND VERIFIED |
| `/updates` | [src/app/updates/page.tsx](../control-center/frontend/src/app/updates/page.tsx) | Update listing/upload | FIXED AND VERIFIED |
| `/monitoring` | [src/app/monitoring/page.tsx](../control-center/frontend/src/app/monitoring/page.tsx) | **NEW** — dashboard stats, heartbeats | FIXED AND VERIFIED |
| `/settings` | [src/app/settings/page.tsx](../control-center/frontend/src/app/settings/page.tsx) | **NEW** — settings page | FIXED AND VERIFIED |
| `/_not-found` | Next.js default | — | PASS |

## Shared components & hooks

| File | API (verified) | Status |
|---|---|---|
| [DataTable.tsx](../control-center/frontend/src/app/components/DataTable.tsx) | `data, columns (Column<T>{key,header,render,sortable,align}), loading, filterable, pageSize, emptyMessage, emptyIcon` | FIXED AND VERIFIED |
| [Toast.tsx](../control-center/frontend/src/app/components/Toast.tsx) | `useToast().showToast({type,title,message})` | FIXED AND VERIFIED |
| [ConfirmModal.tsx](../control-center/frontend/src/app/components/ConfirmModal.tsx) | `useConfirm().open(title,message,onConfirm,{variant,confirmText})` | FIXED AND VERIFIED |
| [useAuth.ts](../control-center/frontend/src/app/hooks/useAuth.ts) | `token, ready, login, logout, apiFetch(path,init)` → `null` on 401, `{__error,status,detail}` on failure | FIXED AND VERIFIED |
| [StatCard.tsx](../control-center/frontend/src/app/components/StatCard.tsx) / [Breadcrumb.tsx](../control-center/frontend/src/app/components/Breadcrumb.tsx) | StatCard + breadcrumb (href `'/'` fixed) | FIXED AND VERIFIED |

## Design system (globals.css)

- `.stat-card` added before `.card-header` — FIXED AND VERIFIED
- Verified classes: `btn-*`, `form-input/label/error`, `card-*`, table classes, `status-badge status-{active,pending,expired,suspended,revoked,inactive}`, `badge-*`, `empty-state`, `skeleton`, `animate-*` — PASS

## Build notes

- Next.js SWC binary was corrupt; repaired with `npm install @next/swc-win32-x64-msvc@14.2.33 --no-save --force` (next 14.2.35).
- Page files must export ONLY default — non-default named exports in `page.tsx` break Next.js route compilation.
