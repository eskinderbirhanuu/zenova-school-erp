# ZENOVA School ERP

Enterprise school management system.

## Architecture

```
ZENOVA/
├── control-center/     — Private admin panel (not sold)
│   ├── backend/        — FastAPI: customer, license, update, monitoring APIs
│   ├── frontend/       — Next.js: admin dashboard
│   └── docker-compose.yml
│
├── school-erp/         — Customer-facing Docker package
│   ├── docker-compose.yml     — Pre-built image deployment
│   ├── .env.example           — Environment template
│   ├── setup-wizard/          — PHP setup wizard
│   └── build.sh               — Build images from source
│
├── backend/            — FastAPI + SQLAlchemy (ERP source)
├── frontend/           — Next.js 16 + React 19 (ERP source)
├── deploy/             — VPS deployment scripts
├── release/            — Release packaging
├── license-server/     — License validation API
└── docs/               — Documentation
```

## Components

| Component | Access | Distribution |
|-----------|--------|-------------|
| Control Center | Admin only | Private — never shipped |
| School ERP | Customer | Docker image only |
| License Server | Public API | Hosted on superadmin.free.nf |

## Quick Start (Development)

```bash
# docker compose requires DB_PASSWORD (no built-in default). Set it in .env first:
echo "DB_PASSWORD=$(python3 -c 'import secrets; print(secrets.token_urlsafe(24))')" >> .env
docker compose up -d
```

## Customer Deployment

```bash
# Customer receives:
#   1. zenova-backend-1.0.0.tar.gz
#   2. zenova-frontend-1.0.0.tar.gz
#   3. docker-compose.yml
#   4. .env.example

docker load < zenova-backend-1.0.0.tar.gz
docker load < zenova-frontend-1.0.0.tar.gz
cp .env.example .env
# Edit .env with license key, passwords
docker compose up -d
```

## Version

1.0.0
