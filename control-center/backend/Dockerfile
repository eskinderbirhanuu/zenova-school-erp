FROM python:3.12-slim AS builder
WORKDIR /app
COPY requirements.txt .
# Install into a venv under /opt (not /root): the runtime user is non-root and cannot read /root.
RUN python -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt

FROM python:3.12-slim AS runtime
WORKDIR /app
# Slow steps first: the build identity changes on every deploy, so it must come
# after the apt/pip layers (otherwise every deploy re-downloads curl).
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*
# SECURITY (F-09): run as a non-root user.
RUN groupadd -r zenova && useradd -r -g zenova -d /app -s /sbin/nologin zenova
COPY --from=builder /opt/venv /opt/venv
# Build identity served by GET /api/v1/version (no secrets: short SHA + UTC time).
ARG GIT_SHA=
ARG BUILD_TIME=
ENV GIT_SHA=$GIT_SHA
ENV BUILD_TIME=$BUILD_TIME
COPY app/ app/
RUN mkdir -p /app/updates && chown zenova:zenova /app/updates
ENV PATH=/opt/venv/bin:$PATH
ENV PYTHONPATH=/app
USER zenova
EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:8001/api/v1/health/live || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
