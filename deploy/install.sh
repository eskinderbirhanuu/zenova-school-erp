#!/usr/bin/env bash
# ZENOVA School Server — One-Command Installer
# Usage: sudo bash install.sh [--domain <ip|host>] [--images <dir>] [--registry <url>]
#                             [--version <tag>] [--license-server <url>] [--sync-secret <value>]
#   or:  curl -fsSL https://zenova.example/install.sh | sudo bash   (embedded fallback compose)
#
# Generated config lives in /opt/zenova/.env.vps (mode 600). Compose reads it
# only via --env-file, so every `docker compose` call below passes it
# explicitly — running compose without --env-file .env.vps will fail on the
# ${DB_PASSWORD:?required} interpolations.

set -euo pipefail

MODE="school"
DOMAIN=""
IMAGES_DIR=""
REGISTRY=""
LICENSE_SERVER_CLI=""
SYNC_SECRET_CLI=""
VERSION="${ZENOVA_VERSION:-latest}"
SKIP_DOCKER_INSTALL=false
SKIP_SSL=false

while [[ $# -gt 0 ]]; do
  case $1 in
    --domain) DOMAIN="$2"; shift 2 ;;
    --images) IMAGES_DIR="$2"; shift 2 ;;
    --registry) REGISTRY="$2"; shift 2 ;;
    --version) VERSION="$2"; shift 2 ;;
    --license-server) LICENSE_SERVER_CLI="$2"; shift 2 ;;
    --sync-secret) SYNC_SECRET_CLI="$2"; shift 2 ;;
    --skip-docker) SKIP_DOCKER_INSTALL=true; shift ;;
    --skip-ssl) SKIP_SSL=true; shift ;;
    -h|--help)
      cat <<EOF
Usage: $0 [options]
Options:
  --domain <ip|host>      Public domain or IP (default: auto-detect public IP)
  --images <dir>          Directory containing pre-built zenova-*.tar.gz images
  --registry <url>        Docker registry to pull from (e.g. docker.io/zenova)
  --version <tag>         Image tag (default: latest)
  --license-server <url>  License authority URL (default: \$ZENOVA_LICENSE_SERVER or render default).
                          Must serve POST /api/v1/license/school-verify (org backend or license-server).
  --sync-secret <value>   Shared secret with the authority (default: generated — must then be
                          copied to the authority's HEARTBEAT_SECRET).
  --skip-docker           Skip Docker/Compose installation (assume already installed)
  --skip-ssl              Skip SSL certificate generation (for LAN-only)
  -h, --help              Show this help
EOF
      exit 0
      ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

log() { echo -e "\033[1;34m[$(date +%H:%M:%S)]\033[0m $*"; }
warn() { echo -e "\033[1;33m[WARN]\033[0m $*" >&2; }
die() { echo -e "\033[1;31m[ERROR]\033[0m $*" >&2; exit 1; }

# Resolve the directory this script (and the repo compose/nginx files) lives
# in BEFORE we cd to /opt/zenova — the copy-from-repo steps below depend on it.
# Empty when piped via curl (no file on disk) — then the embedded fallbacks apply.
SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

# Must run as root
[[ $EUID -eq 0 ]] || die "Run as root: sudo bash $0"

# Machine role guard: this installer belongs on a SCHOOL server only. The
# owner marks the host:  echo S | sudo tee /etc/zenova-role
# (Refusing to run on unmarked/wrong-role hosts prevents installing a school
# stack on the org/control machines.)
ROLE_FILE=""
if [[ -r /etc/zenova-role ]]; then
  ROLE_FILE=/etc/zenova-role
elif [[ -n "${HOME:-}" && -r "$HOME/.zenova-role" ]]; then
  ROLE_FILE="$HOME/.zenova-role"
fi
ROLE_NOW=""
[[ -n "$ROLE_FILE" ]] && ROLE_NOW="$(tr -d '[:space:]' < "$ROLE_FILE" | head -c 8)"
log "Host role marker: ${ROLE_NOW:-none} (school server requires 'S')"
if [[ "$ROLE_NOW" != "S" ]]; then
  if [[ -z "$ROLE_NOW" && "${ZENOVA_ALLOW_UNMARKED:-0}" == "1" ]]; then
    warn "No machine role marker; continuing because ZENOVA_ALLOW_UNMARKED=1 (test/CI only)"
  elif [[ -z "$ROLE_NOW" ]]; then
    die "No machine role marker. Mark this school server first: echo S | sudo tee /etc/zenova-role"
  else
    die "Refused: this installer is for the SCHOOL server (role S); this host is marked '$ROLE_NOW'."
  fi
fi

log "ZENOVA School Server Installer — $(date)"

# Detect Ubuntu
. /etc/os-release
[[ "$ID" == "ubuntu" ]] || die "Only Ubuntu is supported (detected: $ID)"

# Auto-detect domain if not provided
if [[ -z "$DOMAIN" ]]; then
  DOMAIN=$(curl -fsS --max-time 10 ifconfig.me 2>/dev/null || curl -fsS --max-time 10 icanhazip.com 2>/dev/null || hostname -I | awk '{print $1}')
  [[ -n "$DOMAIN" ]] || die "Could not auto-detect domain/IP. Use --domain <ip|host>"
  log "Auto-detected domain: $DOMAIN"
fi

# Install Docker + Compose plugin if needed
if [[ "$SKIP_DOCKER_INSTALL" == false ]]; then
  if ! command -v docker &>/dev/null; then
    log "Installing Docker..."
    apt-get update -qq
    apt-get install -y -qq ca-certificates curl gnupg lsb-release
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -qq
    apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
    systemctl enable --now docker
  fi
  if ! docker compose version &>/dev/null; then
    apt-get install -y -qq docker-compose-plugin
  fi
  log "Docker $(docker --version | cut -d' ' -f3 | tr -d ',') + Compose $(docker compose version --short) ready"
fi

# Prepare directories
INSTALL_DIR="/opt/zenova"
mkdir -p "$INSTALL_DIR"/{ssl,backups,data}
cd "$INSTALL_DIR"

# Load or pull images
if [[ -n "$IMAGES_DIR" && -d "$IMAGES_DIR" ]]; then
  log "Loading images from $IMAGES_DIR"
  for img in "$IMAGES_DIR"/zenova-backend-*.tar.gz "$IMAGES_DIR"/zenova-frontend-*.tar.gz; do
    [[ -f "$img" ]] && docker load < "$img" && log "  Loaded $(basename "$img")"
  done
elif [[ -n "$REGISTRY" ]]; then
  log "Pulling images from $REGISTRY"
  docker pull "$REGISTRY/backend:$VERSION" && docker tag "$REGISTRY/backend:$VERSION" "zenova/backend:$VERSION"
  docker pull "$REGISTRY/frontend:$VERSION" && docker tag "$REGISTRY/frontend:$VERSION" "zenova/frontend:$VERSION"
else
  log "No local images or registry specified. Ensure images are available locally or use --images/--registry"
fi

# Generate .env.vps
ENV_FILE="$INSTALL_DIR/.env.vps"
if [[ ! -f "$ENV_FILE" ]]; then
  log "Generating $ENV_FILE"
  DB_PASS=$(openssl rand -base64 32 | tr -d /=+)
  REDIS_PASS=$(openssl rand -base64 32 | tr -d /=+)
  SECRET_KEY=$(openssl rand -base64 48 | tr -d /=+)
  MASTER_KEY=$(openssl rand -base64 48 | tr -d /=+)

  # License authority: canonical contract (org backend / license-server).
  LICENSE_SERVER_VALUE="${LICENSE_SERVER_CLI:-${ZENOVA_LICENSE_SERVER:-https://zenova-license-server-8kzq.onrender.com}}"

  # Shared secret with the authority (heartbeat/sync HMAC). Prefer the
  # operator-supplied value (--sync-secret); otherwise generate one and say
  # so loudly — it must be copied to the authority or heartbeats are rejected.
  SYNC_SECRET_VALUE="${SYNC_SECRET_CLI:-${SYNC_SECRET:-}}"
  if [[ -z "$SYNC_SECRET_VALUE" ]]; then
    SYNC_SECRET_VALUE=$(openssl rand -base64 32 | tr -d /=+)
    warn "Generated a random SYNC_SECRET (written to $ENV_FILE)."
    warn "Set the SAME value as HEARTBEAT_SECRET on the license authority,"
    warn "or re-run a fresh install with --sync-secret '<shared-secret>'."
  fi

  cat > "$ENV_FILE" <<EOF
DOMAIN=$DOMAIN
DOMAIN_URL=https://$DOMAIN

DB_USER=zenova
DB_PASSWORD=$DB_PASS
DB_NAME=zenova_prod

REDIS_PASSWORD=$REDIS_PASS

SECRET_KEY=$SECRET_KEY

ZENOVA_LICENSE_KEY=
ZENOVA_LICENSE_SERVER=$LICENSE_SERVER_VALUE
SCHOOL_ID=

MASTER_SETUP_KEY=$MASTER_KEY

SYNC_SECRET=$SYNC_SECRET_VALUE
HEARTBEAT_SECRET=$SYNC_SECRET_VALUE

ZENOVA_VERSION=$VERSION
ZENOVA_API_URL=http://backend:8000/api/v1
ZENOVA_APP_MODE=school
EOF
  chmod 600 "$ENV_FILE"
  log "  Generated secure passwords (saved to $ENV_FILE)"
else
  log "Using existing $ENV_FILE (flags --license-server/--sync-secret only apply to a fresh file)"
fi

# Compose helper — ALWAYS --env-file: compose does not read .env.vps by default.
COMPOSE_FILE="$INSTALL_DIR/docker-compose.vps.yml"
compose() { docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"; }

# SSL certificate (self-signed, with SAN so modern browsers accept the name)
if [[ "$SKIP_SSL" == false && ! -f "$INSTALL_DIR/ssl/fullchain.pem" ]]; then
  log "Generating self-signed SSL certificate for $DOMAIN"
  SAN="DNS:$DOMAIN"
  if [[ "$DOMAIN" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    SAN="IP:$DOMAIN,DNS:$DOMAIN"
  fi
  docker run --rm -v "$INSTALL_DIR/ssl:/certs" alpine:3.20 sh -c "
    apk add -q openssl
    openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
      -keyout /certs/privkey.pem -out /certs/fullchain.pem \
      -subj '/CN=$DOMAIN/O=ZENOVA/C=ET' \
      -addext 'subjectAltName=$SAN' 2>/dev/null
  "
fi

# Copy compose file if not present — from the repo checkout this script ran
# from (SCRIPT_DIR), else the embedded fallback below.
if [[ ! -f "$COMPOSE_FILE" ]]; then
  if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/docker-compose.vps.yml" ]]; then
    cp "$SCRIPT_DIR/docker-compose.vps.yml" "$COMPOSE_FILE"
    log "Copied docker-compose.vps.yml from $SCRIPT_DIR"
  else
    warn "Repo compose file not found — writing embedded fallback compose"
    cat > "$COMPOSE_FILE" <<'EOF'
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: ${DB_USER:-zenova}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: ${DB_NAME:-zenova_prod}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-zenova}"]
      interval: 10s; timeout: 5s; retries: 5
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ${REDIS_PASSWORD}
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD}", "ping"]
      interval: 10s; timeout: 5s; retries: 5
    restart: unless-stopped

  backend:
    image: zenova/backend:${ZENOVA_VERSION:-latest}
    expose: ["8000"]
    environment:
      DATABASE_URL: "postgresql://${DB_USER}:${DB_PASSWORD}@db:5432/${DB_NAME}"
      REDIS_URL: "redis://:${REDIS_PASSWORD}@redis:6379/0"
      ENVIRONMENT: production
      SECRET_KEY: ${SECRET_KEY}
      REDIS_PASSWORD: ${REDIS_PASSWORD}
      LICENSE_SERVER_URL: ${ZENOVA_LICENSE_SERVER}
      ZENOVA_LICENSE_KEY: ${ZENOVA_LICENSE_KEY:-}
      SCHOOL_ID: ${SCHOOL_ID:-}
      MASTER_SETUP_KEY: ${MASTER_SETUP_KEY:-}
      SYNC_SECRET: ${SYNC_SECRET:-}
      ALLOWED_ORIGINS: "https://${DOMAIN},http://localhost:3000"
    depends_on:
      db: {condition: service_healthy}
      redis: {condition: service_healthy}
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/v1/health/live"]
      interval: 30s; timeout: 10s; retries: 3; start_period: 30s
    restart: unless-stopped

  frontend:
    image: zenova/frontend:${ZENOVA_VERSION:-latest}
    expose: ["3000"]
    environment:
      ZENOVA_API_URL: ${ZENOVA_API_URL}
      ZENOVA_APP_MODE: ${ZENOVA_APP_MODE:-school}
    depends_on:
      backend: {condition: service_healthy}
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/"]
      interval: 30s; timeout: 10s; retries: 3; start_period: 30s
    restart: unless-stopped

  sync-worker:
    image: zenova/backend:${ZENOVA_VERSION:-latest}
    command: ["python", "-m", "app.workers.sync_worker"]
    environment:
      DATABASE_URL: "postgresql://${DB_USER}:${DB_PASSWORD}@db:5432/${DB_NAME}"
      SECRET_KEY: ${SECRET_KEY}
      REDIS_URL: "redis://:${REDIS_PASSWORD}@redis:6379/0"
      REDIS_PASSWORD: ${REDIS_PASSWORD}
      SYNC_SECRET: ${SYNC_SECRET:-}
    depends_on:
      db: {condition: service_healthy}
      redis: {condition: service_healthy}
    restart: unless-stopped

  backup-worker:
    # No backup_worker module exists — nightly pg_dump via the postgres image,
    # mirroring deploy/docker-compose.vps.yml.
    image: postgres:16-alpine
    entrypoint: |
      sh -c 'while true; do \
        pg_dump "postgresql://${DB_USER:-zenova}:${DB_PASSWORD}@db:5432/${DB_NAME:-zenova_prod}" \
        --no-owner --no-acl -f /backups/zenova_$$(date +%%Y%%m%%d_%%H%%M%%S).sql && \
        find /backups -name "*.sql" -mtime +7 -delete; \
        sleep 86400; \
      done'
    depends_on:
      - db
    volumes:
      - ./backups:/backups
    environment:
      DB_USER: ${DB_USER:-zenova}
      DB_PASSWORD: ${DB_PASSWORD}
      DB_NAME: ${DB_NAME:-zenova_prod}
    healthcheck:
      disable: true
    restart: unless-stopped

  nginx:
    image: nginx:1.26-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./ssl:/etc/nginx/ssl:ro
    depends_on:
      frontend: {condition: service_healthy}
      backend: {condition: service_healthy}
    restart: unless-stopped

volumes:
  pgdata:
  redisdata:
EOF
  fi
fi

# nginx.conf — prefer the repo's (runtime-config.js, WS proxy, security headers)
NGINX_CONF="$INSTALL_DIR/nginx.conf"
if [[ ! -f "$NGINX_CONF" && -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/nginx.conf" ]]; then
  cp "$SCRIPT_DIR/nginx.conf" "$NGINX_CONF"
  log "Copied nginx.conf from $SCRIPT_DIR"
fi
if [[ ! -f "$NGINX_CONF" ]]; then
  log "Creating minimal nginx.conf"
  cat > "$NGINX_CONF" <<'EOF'
events { worker_connections 1024; }
http {
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;
  sendfile      on;
  keepalive_timeout 65;

  upstream frontend { server frontend:3000; }
  upstream backend { server backend:8000; }

  server {
    listen 80;
    server_name _;
    return 301 https://$host$request_uri;
  }

  server {
    listen 443 ssl http2;
    server_name _;
    ssl_certificate /etc/nginx/ssl/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location /api/v1/ {
      proxy_pass http://backend;
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
      proxy_pass http://frontend;
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection "upgrade";
    }
  }
}
EOF
fi

# Validate config before touching anything
log "Validating Compose configuration..."
compose config --quiet || die "Invalid Compose configuration — check $ENV_FILE"

# Start data services first, migrate once, then start the app. (The backend
# entrypoint also runs migrations on its own start; doing it explicitly here
# means a failed migration stops the install instead of crash-looping the API.)
DB_USER_VAL=$(grep -E '^DB_USER=' "$ENV_FILE" | tail -1 | cut -d= -f2-); DB_USER_VAL="${DB_USER_VAL:-zenova}"
DB_NAME_VAL=$(grep -E '^DB_NAME=' "$ENV_FILE" | tail -1 | cut -d= -f2-); DB_NAME_VAL="${DB_NAME_VAL:-zenova_prod}"
REDIS_PASS_VAL=$(grep -E '^REDIS_PASSWORD=' "$ENV_FILE" | tail -1 | cut -d= -f2-)

log "Starting database and Redis..."
compose up -d db redis
for i in $(seq 1 30); do
  compose exec -T db pg_isready -U "$DB_USER_VAL" -d "$DB_NAME_VAL" >/dev/null 2>&1 && break
  sleep 2
done
for i in $(seq 1 30); do
  [[ -z "$REDIS_PASS_VAL" ]] && break
  compose exec -T redis redis-cli -a "$REDIS_PASS_VAL" ping >/dev/null 2>&1 && break
  sleep 2
done

log "Running database migrations..."
compose run --rm --no-deps -T --entrypoint alembic backend upgrade head \
  || die "Database migration failed; application services were not started (check: compose logs backend)"

log "Starting ZENOVA stack..."
compose up -d

# Verify in-container (backend/frontend ports are `expose`d, not published,
# so localhost curl from the host can never reach them).
log "Verifying endpoints (this can take a minute on first boot)..."
BACKEND_OK=false
for i in $(seq 1 60); do
  if compose exec -T backend curl -fsS --max-time 5 "http://127.0.0.1:8000/api/v1/health/live" >/dev/null 2>&1; then
    BACKEND_OK=true; break
  fi
  sleep 3
done
if [[ "$BACKEND_OK" == true ]]; then log "  Backend: OK"; else warn "  Backend: not responding yet — check logs"; fi

FRONTEND_OK=false
for i in $(seq 1 20); do
  if compose exec -T frontend wget -qO- -T 5 "http://127.0.0.1:3000/" >/dev/null 2>&1; then
    FRONTEND_OK=true; break
  fi
  sleep 3
done
if [[ "$FRONTEND_OK" == true ]]; then log "  Frontend: OK"; else warn "  Frontend: not responding yet — check logs"; fi

echo ""
log "=== ZENOVA School Server Installed ==="
echo ""
echo "  URL:        https://$DOMAIN"
echo "  Installer:  https://$DOMAIN/installer"
echo "  Login:      https://$DOMAIN/login"
echo "  Config:     $ENV_FILE"
echo "  Logs:       docker compose --env-file \"$ENV_FILE\" -f \"$COMPOSE_FILE\" logs -f"
echo ""
echo "Next steps:"
echo "  1. Open https://$DOMAIN in a browser (accept the self-signed certificate)"
echo "  2. Complete the installer: school code + MAIN license key issued for that school"
echo "  3. Create your admin account"
echo "  4. Log in and start using ZENOVA!"
echo ""
echo "Reminder: ZENOVA_LICENSE_SERVER and SYNC_SECRET in $ENV_FILE must match"
echo "the license authority (org backend / license-server). If you change them,"
echo "recreate the backend:"
echo "  docker compose --env-file \"$ENV_FILE\" -f \"$COMPOSE_FILE\" up -d backend sync-worker"
echo ""
log "Installation complete!"
