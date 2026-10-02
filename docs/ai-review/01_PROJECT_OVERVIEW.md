# Project Overview

## Evidence
This review inspected the repository as present on 2026-08-22. Verified counts are 89 backend model files, 53 service files, 56 API endpoint files, 43 Alembic revisions, 233 frontend `page.tsx` files, and 71 frontend component files. Counts include `__init__.py`/support files where the glob includes them.

## Architecture
ZENOVA is a monorepo with two operational products: the customer School ERP and the private Control Center. A separate `license-server/` exists for cloud licensing. `mobile-app/` is an Expo/React Native client. Deployment assets support Docker Compose, Nginx, school/VPS, Control Center, and license-server modes.

## Stack
- Backend: Python, FastAPI, SQLAlchemy, Pydantic settings, PostgreSQL-oriented persistence, Redis, Alembic.
- Frontend: Next.js 16, React 19, TypeScript, TanStack Query, Axios, Radix UI, Tailwind, Recharts, Playwright, Vitest.
- Mobile: Expo/React Native with service-based API, local cache/queue, push notifications, and school resolution.
- Security/integrations: JWT HS256/optional RS256, HTTP-only cookies, CSRF token cookie/header, MFA/WebAuthn, Chapa, Telegram, RSA license files, HMAC sync/heartbeat, FCM.

## Application Flow
Browser requests pass through Next middleware for public routes, server role/path gating, and setup redirects. The browser calls `/api/v1`; FastAPI middleware applies CORS, security headers, request IDs/logging, rate limits, upload checks, CSRF, and exception handling. Endpoint dependencies authenticate the session, check permissions/license state, and call services. Services use SQLAlchemy models and enqueue sync/audit work.

## Major Modules
Authentication and recovery; school/branch/users/RBAC; students/parents/teachers/staff; academic years/classes/sections/subjects/exams/report cards; attendance; finance/payments/payroll/procurement; HR; inventory/store; library; cafeteria; communication/notifications; NFC/QR/cards; corporate organization; licensing; backup; sync/conflicts; reports; setup/installer.

## Important Integrations
Chapa payment initialization/verification/webhooks; Telegram bot webhooks; FCM push relay; cloud or organization license authority; WebSocket notifications; optional WebAuthn; Redis-backed rate limits/session blacklists/caches; Docker/Nginx deployment.

## Boundary
This document describes source structure. Production behavior, deployment configuration, database contents, reverse-proxy behavior, and external gateway behavior are **UNVERIFIED — requires runtime verification** unless separately tested.
