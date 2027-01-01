# ZENOVA — Enterprise School Management Platform

Hybrid School ERP (Local Server + Cloud VPS) for schools with 500–20,000 students. Built with FastAPI + Next.js 16 + PostgreSQL 16.

## Quick Start

```bash
# Backend
cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Frontend
cd frontend && npm run dev

# Seed demo data (after backend is up)
cd backend && python scripts/seed_demo.py
```

## URLs

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| API Docs (Swagger) | http://localhost:8000/docs |
| Super Admin Login | http://localhost:3000/super-admin/login |
| School Login | http://localhost:3000/login |

## Login Credentials

| Role | Email | Password |
|------|-------|----------|
| Super Admin | eskinderbirhanuu@gmail.com | Zenova@2026Admin! |
| Demo Teachers | firstname.lastname@zenova.demo | test1234 |
| Demo Staff | position.name@zenova.demo | test1234 |
| Demo Parents | parent.lastnameN@zenova.demo | test1234 |

Run `python scripts/seed_demo.py` to create all demo accounts (dynamic per-role emails).

## Demo Licenses

| Type | Key |
|------|-----|
| Main (yearly) | ZNV-A1B2-C3D4-E5F6-ABCD |
| Branch (yearly) | ZNV-DCBA-6F5E-4D3C-2B1A |

## Network Access (from phone)

- Wi-Fi IP: `http://192.168.1.5:3000` (not VirtualBox `192.168.56.1`)
- Backend exposed on `0.0.0.0:8000`
- Frontend exposed on `0.0.0.0:3000`

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python FastAPI 0.115.6 |
| ORM | SQLAlchemy 2.0.36 |
| Database | PostgreSQL 16 (psycopg2) |
| Migrations | Alembic 1.14.1 |
| Auth | JWT (python-jose) + bcrypt (passlib) |
| Cache | Redis 7 |
| Frontend | Next.js 16.2.9 (webpack WASM fallback) |
| Styling | Tailwind CSS v4 |
| UI | Radix UI + Shadcn |
| Charts | Recharts 2.15.0 |
| Animations | Framer Motion 12.40.0 |
| Icons | Lucide React 1.21.0 |

## Documentation Index

| Doc | Audience | Description |
|-----|----------|-------------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Developers | System architecture, project structure, patterns |
| [DATABASE.md](DATABASE.md) | Developers | Schema, models, relationships, migrations |
| [API.md](API.md) | Developers | Endpoint reference, integration guide |
| [SECURITY.md](SECURITY.md) | Developers | Auth, RBAC, network security, hardening |
| [FINANCE.md](FINANCE.md) | Developers | Double-entry accounting, GL, billing, payroll |
| [DEPLOYMENT.md](DEPLOYMENT.md) | IT Admins | Docker, Ubuntu server, VPS/on-prem, scripts |
| [LICENSE.md](LICENSE.md) | Developers | License system, key generation, anti-piracy |
| [REGISTRATION.md](REGISTRATION.md) | Developers | Registration rules, parent linking, QR/NFC |
| [ROADMAP.md](ROADMAP.md) | Developers | Phases, milestones, completed/remaining |
| [REVIEWS.md](REVIEWS.md) | Developers | Code review findings, contradictions, fixes |
| [DESIGN.md](DESIGN.md) | Developers | Design system, components, subpage patterns |
| [MODULES.md](MODULES.md) | Developers | Per-module documentation |
| [CHANGELOG.md](CHANGELOG.md) | Developers | Agent decisions, changes, migrations |
| [COMPLETED_WORK.md](COMPLETED_WORK.md) | Developers | Full output of AI implementation session |
| [CUSTOMER.md](CUSTOMER.md) | School Staff | Customer-facing: features, setup, backup, FAQ |
| [DRY_RUN_CHECKLIST.md](DRY_RUN_CHECKLIST.md) | IT Admins | Production dry-run checklist for deployment verification |
| [LICENSE_AUDIT.md](LICENSE_AUDIT.md) | Developers | License system audit findings and verification |
| [CONTROL_CENTER_UI_AUDIT.md](CONTROL_CENTER_UI_AUDIT.md) | Developers | Control Center governance interface audit |
| [MULTI_SCHOOL_ARCHITECTURE.md](MULTI_SCHOOL_ARCHITECTURE.md) | Developers | Multi-school tenancy model and isolation verification |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | Developers | Comprehensive audit status across license, UI, and architecture |
| [CONTROL_CENTER_IMPLEMENTATION_PLAN.md](CONTROL_CENTER_IMPLEMENTATION_PLAN.md) | Developers | Implementation roadmap, test status, and recommendations |
| [SECURITY_AUDIT_2026-10-12.md](SECURITY_AUDIT_2026-10-12.md) | Developers | Full-stack security audit (Batches 1–3: auth/installer/license, sync/heartbeat/device-review, payments/mobile/WS) — supersedes SECURITY_AUDIT.md (2026-09-07) |
| [SCHOOL_CONTROL_CHANNEL.md](SCHOOL_CONTROL_CHANNEL.md) | Developers, IT Admins | School ⇄ Control Center reporting, fleet presence window, the one licence rule, the mobile licence lock, and how to enable it |
| [CONTROL_CENTER_EMPLOYEES.md](CONTROL_CENTER_EMPLOYEES.md) | Developers, CC Owners | Control Center employees: hire, profiles, team dashboards, first-login flow, recovery, least-privilege console gate |

## AI Audit Series (GLM-5.2, 2026-06-30)

Analysis-only documentation produced for DeepSeek V4 Flash to implement. No code was modified.

| Doc | Description |
|-----|-------------|
| [AI_ANALYSIS.md](AI_ANALYSIS.md) | Master analysis: 18 prioritized issues with severity, complexity, impact |
| [SECURITY_AUDIT.md](SECURITY_AUDIT.md) | Vulnerabilities, attack scenarios, fixes (Critical → Low) |
| [ARCHITECTURE_REVIEW.md](ARCHITECTURE_REVIEW_2026-06-30_GLM.md) | Tenancy, sync, offline-first, scalability, RLS recommendation |
| [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) | 12 bottlenecks: N+1, COUNT-based numbers, single worker, indexes |
| [CODE_IMPROVEMENTS.md](CODE_IMPROVEMENTS.md) | 15 refactoring opportunities with risks |
| [TECHNICAL_DEBT.md](TECHNICAL_DEBT.md) | 20-item debt register |
| [DEEPSEEK_TASKS.md](DEEPSEEK_TASKS.md) | 26 step-by-step tasks (P0→P3) for implementation |
| [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) | Go/no-go: score 7.7/10, blockers resolved, deploy checklist |

## APU Multi-School Docs

One APU mobile app → many schools (TEACHER / PARENT / STUDENT).

| Doc | Description |
|-----|-------------|
| [APU_OVERVIEW.md](APU_OVERVIEW.md) | What/why/how/what-it-reuses, principles, risk summary |
| [APU_ARCHITECTURE.md](APU_ARCHITECTURE.md) | Components, boot flow, branding, tenant isolation |
| [APU_USER_ROLES.md](APU_USER_ROLES.md) | The 3 supported roles + per-role capability map |
| [APU_AUTHENTICATION.md](APU_AUTHENTICATION.md) | Login, refresh, MFA, CSRF, secure token storage |
| [APU_SCHOOL_RESOLUTION.md](APU_SCHOOL_RESOLUTION.md) | School-ID → branding → endpoint flow |
| [APU_NETWORK_ARCHITECTURE.md](APU_NETWORK_ARCHITECTURE.md) | Local / cloud / hybrid connectivity model |
| [APU_API_INTEGRATION.md](APU_API_INTEGRATION.md) | Endpoint inventory + APU reuse map |
| [APU_CLOUD_PARENT_STUDENT_MODE.md](APU_CLOUD_PARENT_STUDENT_MODE.md) | Cloud-first parent/student paths |
| [APU_LOCAL_TEACHER_MODE.md](APU_LOCAL_TEACHER_MODE.md) | LAN-first teacher path (design) |
| [APU_SYNC_ARCHITECTURE.md](APU_SYNC_ARCHITECTURE.md) | Offline queue + replay + idempotency (design) |
| [APU_OFFLINE_FIRST.md](APU_OFFLINE_FIRST.md) | Per-role offline behavior (design) |
| [APU_NOTIFICATIONS.md](APU_NOTIFICATIONS.md) | Push channel design + permission fix |
| [APU_PUSH_FCM_SETUP.md](APU_PUSH_FCM_SETUP.md) | Runbook: FCM credentials on the school server + APK rebuild for on-device push verification |
| [APU_DEPLOYMENT.md](APU_DEPLOYMENT.md) | Build/install pipeline, env vars, known gaps |
| [APU_SECURITY.md](APU_SECURITY.md) | Applied security hardening (verified by tests) |
| [APU_CERT_TRUST_POLICY.md](APU_CERT_TRUST_POLICY.md) | LAN certificate trust policy (self-signed certs, SPKI pinning) |
| [APU_GAPS_AND_DEPENDENCIES.md](APU_GAPS_AND_DEPENDENCIES.md) | Classified backend/mobile/design gaps |
| [APU_IMPLEMENTATION_PLAN.md](APU_IMPLEMENTATION_PLAN.md) | Phased build plan with verification gates |
| [APU_IMPLEMENTATION_STATUS.md](APU_IMPLEMENTATION_STATUS.md) | Evidence-based status of every APU feature (WORKING/PARTIAL/BLOCKED) |
| [APU_QR_SCANNER.md](APU_QR_SCANNER.md) | Camera QR scanning: contract, permission states, offline policy, evidence |
| [APU_OFFLINE_TESTING.md](APU_OFFLINE_TESTING.md) | Offline queue behaviour, backoff, conflict policy, device test script |
| [APU_RELEASE_CHECKLIST.md](APU_RELEASE_CHECKLIST.md) | Android/Play readiness: package, permissions, data safety, blockers |
| [MOBILE_APP_UI_UX_AUDIT_2026-10-29.md](MOBILE_APP_UI_UX_AUDIT_2026-10-29.md) | Mobile UI/UX review, changes, validation, and remaining device checks |
| [MOBILE_APP_UI_UX_PASS_2026-11-03.md](MOBILE_APP_UI_UX_PASS_2026-11-03.md) | Home-screen hierarchy, form autofill/keyboard flow, alert + heading semantics |

## Security Documentation (2026-07-05)

Anti-piracy and source protection architecture across 18 defense layers.

| Doc | Description |
|-----|-------------|
| [security/01_LICENSE_ARCHITECTURE.md](security/01_LICENSE_ARCHITECTURE.md) | License types, key format, RSA-signed .lic files, feature locking |
| [security/02_DEVICE_BINDING.md](security/02_DEVICE_BINDING.md) | Hardware fingerprinting (8 components), 75% tolerance, review mode |
| [security/03_ANTI_PIRACY.md](security/03_ANTI_PIRACY.md) | Watermarks, honeytokens, multi-installation detection, legal |
| [security/04_DOCKER_PROTECTION.md](security/04_DOCKER_PROTECTION.md) | Multi-stage builds, distroless images, non-root, image signing |
| [security/05_BACKEND_PROTECTION.md](security/05_BACKEND_PROTECTION.md) | Nuitka/PyInstaller compilation, PyArmor obfuscation, C extension |
| [security/06_FRONTEND_PROTECTION.md](security/06_FRONTEND_PROTECTION.md) | Minification, obfuscation, watermark injection, anti-debugging |
| [security/07_TAMPER_DETECTION.md](security/07_TAMPER_DETECTION.md) | File integrity monitoring, monkey-patch detection, runtime checks |
| [security/08_AUDIT_SYSTEM.md](security/08_AUDIT_SYSTEM.md) | License audit events, alerting rules, anti-piracy dashboard |
| [security/09_DISASTER_RECOVERY.md](security/09_DISASTER_RECOVERY.md) | Server replacement, backup encryption, emergency access |
| [security/10_SECURITY_ROADMAP.md](security/10_SECURITY_ROADMAP.md) | 8-week phased implementation plan, resource estimates, success criteria |

## Private Server Deployment (LAN)

Planning and execution record for hosting the Licence Server, Control Center and ERP on one private LAN server.

| Document | Contents |
|----------|----------|
| [server-deployment/01_SERVER_INSPECTION.md](server-deployment/01_SERVER_INSPECTION.md) | Read-only inspection of the target host (OS, hardware, network, services, exposure) |
| [server-deployment/02_NETWORK_ARCHITECTURE.md](server-deployment/02_NETWORK_ARCHITECTURE.md) | Subnet, address plan, published ports, Docker networks, firewall, LAN TLS |
| [server-deployment/03_SERVICE_ARCHITECTURE.md](server-deployment/03_SERVICE_ARCHITECTURE.md) | The three systems, data flow, licence state machine, host layout, image supply |
| [server-deployment/04_DEPLOYMENT_PLAN.md](server-deployment/04_DEPLOYMENT_PLAN.md) | Exact change list, phases, acceptance criteria, risk register |
| [server-deployment/05_LICENSE_INTEGRATION.md](server-deployment/05_LICENSE_INTEGRATION.md) | Endpoints, payloads, rejection matrix, fixed issuance defects |
| [server-deployment/06_SECURITY_REVIEW.md](server-deployment/06_SECURITY_REVIEW.md) | SSH, firewall, TLS, secrets, data protection, residual risks |
| [server-deployment/07_BACKUP_AND_RECOVERY.md](server-deployment/07_BACKUP_AND_RECOVERY.md) | What is backed up, script, verification, restore procedure |
| [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) | Current nightly backup, UI/CLI restore, known gaps, one-page recovery runbook (English + Amharic) |
| [server-deployment/08_LAN_AND_MOBILE_TESTS.md](server-deployment/08_LAN_AND_MOBILE_TESTS.md) | LAN/Android/Control Center test plan |
| [server-deployment/09_DEPLOYMENT_RESULTS.md](server-deployment/09_DEPLOYMENT_RESULTS.md) | Execution log and recorded results (currently pre-deployment) |
| [server-deployment/10_ROLLBACK_GUIDE.md](server-deployment/10_ROLLBACK_GUIDE.md) | Service, image, database, stack and host rollback |

## Engineering Records

| Document | Contents |
|----------|----------|
| [AUTONOMOUS_ENGINEERING_MASTER_REPORT.md](AUTONOMOUS_ENGINEERING_MASTER_REPORT.md) | Current evidence baseline: verified architecture, page inventory, defects fixed with their regression tests, remaining work |
| `../scripts/page-audit.mjs` | Repeatable page inventory: `node scripts/page-audit.mjs --summary` from the repo root |

## Core Rules

1. No hard delete — soft delete only (`deleted_at` timestamp)
2. Everything audited — every mutation creates audit log
3. Everything traceable — who, when, IP, device, old/new values
4. Everything recoverable — audit trail allows full reconstruction
5. Finance uses Double Entry Accounting — every journal entry: Debit = Credit
6. Parent Portal and Student Portal are cloud only
7. Local staff become View Only outside school network
8. SUPER_ADMIN has unrestricted access everywhere

## Known Issues

- SWC binary (`@next/swc-win32-x64-msvc`) incompatible; falls back to WASM
- Next.js compilation slow on first request (WASM fallback)
- No automated PII encryption at rest
- No DB-level Row-Level Security (tenancy enforced in app code only)
- Demo credentials are committed in this README (`Login Credentials` and `Demo Licenses`). Rotate them and keep production secrets in `.env` files, never in tracked documentation
