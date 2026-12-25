# ZENOVA Ecosystem Audit — Phase Zero Discovery

**Review date:** 2026-10-29  
**Status:** Phase Zero complete; subsequent audit phases remain in progress  
**Mode:** Read-only discovery. No application, configuration, test, database, or infrastructure files were changed in this phase.

## Repository baseline

| Property | Observed value |
|---|---|
| Workspace / repository root | `C:\Users\john\Pictures\ZENOVA` |
| Git remote | `github.com/eskinderbirhanuu/zenova-school-erp.git` |
| Branch | `feature/mobile-design-audit-cleanup` |
| HEAD | `ee44f8e597f26f8f0d3a321d0de868edc883720d` |
| Current working-tree status | 233 entries: 110 modified, 1 deleted, 122 untracked |
| Submodules | No `.gitmodules` file found |
| Nested repositories | No nested `.git` markers found in discovered component folders |
| Sibling Git roots under `C:\Users\john\Pictures` | Only this repository was found |
| Workspace definitions | No `*.code-workspace` file found at the repository root |

The dirty worktree is user-owned state and was not cleaned, staged, reset, or otherwise
changed. The 233-entry count is a point-in-time measurement for this phase; it is not
assumed to match earlier status counts. The previous Stage A index's file totals and
test outcomes are historical evidence, not current test execution.

## Git-tracked inventory at this revision

`git ls-files` reported **3,932 tracked paths**. This denominator includes source,
documentation, generated graph artifacts, agent configuration, and other repository
content; it is not a count of production source files.

| Top-level path | Tracked paths |
|---|---:|
| `backend/` | 426 |
| `frontend/` | 476 |
| `mobile-app/` | 97 |
| `control-center/` | 78 |
| `license-server/` | 29 |
| `deploy/` | 26 |
| `school-erp/` | 6 |
| `zenova-docs/` | 106 |
| `release/` | 7 |
| `presentation/` | 23 |
| `scripts/` | 12 |
| `k8s/` | 10 |
| `ci/` | 5 |
| `nginx/` | 1 |
| `docs/` | 527 |
| `graphify-out/` | 1,866 |
| `.agent/` | 29 |
| `.agents/` | 131 |
| `.github/` | 6 |
| `.opencode/` | 40 |
| repository root | 31 |
| **Total** | **3,932** |

Generated/vendor exclusions and per-file inspection statuses are deferred to the
complete file inventory. The `graphify-out/` count is generated graph content and
must not be treated as application source coverage.

## Discovered components and boundaries

All components below are directories or deployment artifacts inside the single Git
repository above. No separate source repository for the mobile app, Control Center,
or License Server was discovered.

| Component | Location | Evidence of stack / purpose | Source and runtime boundary |
|---|---|---|---|
| School ERP backend | `backend/` | FastAPI, SQLAlchemy, Alembic, PostgreSQL/Redis dependencies; root Compose uses the backend image/service. | Source is present. No live school instance was queried in this phase. |
| School ERP web frontend | `frontend/` | Next.js 16.2.9, React 19.2.4; scripts include dev, build, type-check, Vitest, and Playwright. | Source is present. No browser session was run in this phase. |
| ZENOVA mobile app / APU | `mobile-app/` | Expo 57.0.16, React Native 0.86.2; package scripts include unit tests, type-checks, and E2E suites. | Source is present. The available package identifies this in-repository app; no distinct mobile-app repository was found. |
| Control Center backend | `control-center/backend/` | FastAPI/SQLAlchemy, PostgreSQL driver and Pydantic settings dependencies; its Dockerfile runs an API on port 8001. | Source is present. A private Control Center deployment is described by configuration/comments, but its live state was not accessed. |
| Control Center frontend | `control-center/frontend/` | Next.js 14 and React 18 in its package manifest. | Source is present. No browser or deployed UI was checked. |
| License Server | `license-server/` | FastAPI service; Render configuration selects SQLite and a Docker deployment. | Source is present. The deployment target is documented in `render.yaml`; no hosted endpoint was queried. |
| Customer School ERP package | `school-erp/` | Customer-facing Compose package, prebuilt image workflow, and PHP setup wizard, as described in its README. | Distribution/deployment package for the ERP; not a separate source repository. |
| Deployment and operations | `deploy/`, `release/`, `k8s/`, `ci/`, `nginx/` | Multiple Compose files, Dockerfiles, Nginx configs, deployment/install scripts, release packagers, Kubernetes manifests, and CI Compose config are present. | Configuration is inspectable. No service was started, stopped, deployed, or reconfigured. |
| Documentation site | `zenova-docs/` | MkDocs Material configuration and static documentation content. | Separate docs-site build surface in the monorepo, not an ERP API or frontend module. |
| Presentation assets | `presentation/` | Supporting presentation assets/tools by directory name and tracked-file inventory. | Not identified as a production application in this phase; detailed file review deferred. |

### Connection overview (source/configuration evidence only)

```text
School ERP web ── HTTP/WebSocket API ──> School ERP backend ──> PostgreSQL + Redis
Mobile app ────── school APIs / CC APIs ─> School backend and Control Center
Control Center ── management/license calls ─> License Server and school deployments
School backend ── license/heartbeat/sync calls ─> organization/license services
Nginx / Compose / release scripts ── package and route the deployable services
```

This is a discovery map, not a fully traced contract diagram. Authentication,
payloads, retries, failure behavior, tenant boundaries, and actual persistence are
reserved for the integration/API/database phases. No arrow above is runtime-verified.

## Deployment evidence and configuration caveats

- The root README describes a customer distribution of prebuilt backend/frontend
  images and a private Control Center; the `school-erp/` README describes a Docker
  customer package and PHP setup wizard.
- `render.yaml` declares a Docker web service rooted at `license-server/` with
  SQLite configuration. This establishes declared deployment intent, not current
  hosting health.
- `deploy/docker-compose.vps.yml`, `deploy/docker-compose.cc.yml`,
  `deploy/docker-compose.three-systems.yml`, the root Compose file, and
  `school-erp/docker-compose.yml` describe distinct topologies. They must not be
  treated as interchangeable without reviewing their environment variables,
  ports, images/build contexts, health checks, and startup behavior.
- `deploy/docker-compose.three-systems.yml` contains credential-like fallback
  configuration values. Values are intentionally omitted here. Whether that stack
  is used in any environment is **unknown**; Phase Nine must assess the defaults
  and deployment path before assigning impact or severity.
- The repository includes deployment references to local and central systems, but
  no current live server inventory, DNS/TLS state, or cloud account state was
  verified.

## Graph artifact status

`graphify-out/` contains `graph.json`, `manifest.json`, `GRAPH_REPORT.md`, and cache
content. `GRAPH_REPORT.md` says the graph was built from commit `fcb65e37`, whereas
the current checkout is `ee44f8e597f26f8f0d3a321d0de868edc883720d`; the graph is
therefore stale by commit identity. The `graphify` CLI was not found on PATH or in
the checked local executable locations, so `graphify query` could not run. No
graph-derived relationships were treated as current evidence. The graph was not
updated because that would modify generated files.

## Scope boundaries and unknowns

- No additional repository outside the workspace was found in the direct parent
  folder checked. A separate ZENOVA App repository was not found; `mobile-app/`
  exists inside this repository.
- There is no evidence from this phase that any configured production endpoint,
  server, license service, or IP address is currently reachable or deployed.
- There is no current runtime/browser test evidence from this phase.
- The customer bundle's generated images and artifacts are not equivalent to
  inspectable source and are not assumed to represent the current source revision.
- The root README's component list does not enumerate every discovered directory
  (including `mobile-app/`, `zenova-docs/`, `k8s/`, and `ci/`). The intended status
  of these omitted components and documentation is unresolved and is carried to
  the requirements/documentation phase.
- `00_AUDIT_INDEX.md` already exists as the Stage A index. It was preserved; this
  continuation is tracked through `CONTINUATION_AUDIT_INDEX.md` to avoid
  overwriting it.

## Phase result

Phase Zero discovery is **COMPLETE for the accessible workspace**. Discovery does
not imply full audit coverage. File-level inventory, requirements reconciliation,
UI/forms, full API inventory, database/RLS, security, integrations, infrastructure,
performance, safe tests, and consolidated handoff remain in progress or not yet
started. The overall audit status remains **PARTIALLY COMPLETE**.

## Evidence read in this phase

- `README.md`
- `school-erp/README.md`
- `frontend/package.json`
- `mobile-app/package.json`
- `control-center/frontend/package.json`
- `backend/requirements.txt`
- `backend/pyproject.toml`
- `control-center/backend/requirements.txt`
- `control-center/backend/Dockerfile`
- `control-center/backend/app/main.py`
- `license-server/requirements.txt`
- `license-server/Dockerfile`
- `license-server/app/main.py`
- `render.yaml`
- `docker-compose.yml`
- `school-erp/docker-compose.yml`
- `deploy/docker-compose.vps.yml`
- `deploy/docker-compose.cc.yml`
- `deploy/docker-compose.three-systems.yml`
- `mobile-app/app.json`
- `zenova-docs/mkdocs.yml`
- `graphify-out/GRAPH_REPORT.md`
- Git metadata, tracked-path listing, and worktree summary
