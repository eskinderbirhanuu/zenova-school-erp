# The PostgreSQL client version must match the database server. A 17 client
# dumping a 16 server writes `SET transaction_timeout = 0`, which 16 rejects, so
# the dump could not be restored. Copying the binaries from the same image tag
# the database runs (`postgres:16`) makes the two versions identical by
# construction, and needs no third-party APT repository.
FROM postgres:16-bookworm AS pgclient

FROM python:3.12-slim-bookworm AS builder

WORKDIR /app

# No compiler: every requirement has a manylinux wheel (psycopg2-binary).
# Slow school-server links made pip abort a 2 MB wheel on a 15 s read timeout;
# a longer timeout and a few retries keep a release build repeatable.
ENV PIP_DEFAULT_TIMEOUT=120 \
    PIP_RETRIES=10
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# ── Runtime stage (no build toolchain, smaller attack surface) ─────────
FROM python:3.12-slim-bookworm

WORKDIR /app

# Backup and restore are part of the product: without `pg_dump`/`psql` the Backup
# screen wrote a placeholder file and no restore could ever run. `age` encrypts
# each backup, which is on by default.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 curl age && rm -rf /var/lib/apt/lists/*

COPY --from=pgclient /usr/lib/postgresql/16 /usr/lib/postgresql/16
RUN ln -sf /usr/lib/postgresql/16/bin/pg_dump /usr/local/bin/pg_dump \
    && ln -sf /usr/lib/postgresql/16/bin/psql /usr/local/bin/psql \
    && ln -sf /usr/lib/postgresql/16/bin/pg_restore /usr/local/bin/pg_restore \
    && pg_dump --version

RUN groupadd -r zenova && useradd -r -g zenova -d /app -s /sbin/nologin zenova
# The server identity file (/data/server_id.json) is written at install time.
# A named volume mounted here inherits this directory's owner, so it must belong
# to the app user: a root-owned volume made every fresh install fail with
# PermissionError right after the licence check.
RUN mkdir -p /data && chown zenova:zenova /data

COPY --from=builder /usr/local /usr/local
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

COPY --chown=zenova:zenova . .
# Shell scripts must arrive with LF endings (`exec ./docker-entrypoint.sh` fails
# with "no such file or directory" when the shebang ends in CR). A Windows
# subtree archive ignored the root .gitattributes, so backend/ has its own.
RUN chmod +x docker-entrypoint.sh

# Runtime-writable state (identity file, backups) lives outside the copied tree.
RUN mkdir -p /app/data/backups /app/app/data && chown -R zenova:zenova /app/data /app/app/data

USER zenova

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -fsS http://localhost:8000/api/v1/health/live || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
