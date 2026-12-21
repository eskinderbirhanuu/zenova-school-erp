#!/usr/bin/env bash
# ZENOVA School ERP — customer installer.
#
#   bash install.sh
#
# It does every step the installation guide lists, so a customer never edits a
# file to get a working system:
#   1. checks Docker, RAM and disk
#   2. loads the two images that came in the package
#   3. writes .env with freshly generated secrets (mode 600)
#   4. creates a self-signed certificate so the browser gets HTTPS
#   5. starts the stack and waits until the API answers
#   6. prints the address of the setup wizard
#
# Non-interactive use (for a scripted deployment):
#   ZENOVA_LICENSE_SERVER=https://cc.example.com \
#   ZENOVA_AUTHORITY_URLS=https://cc.example.com,https://cc-alias.example.com \
#   ZENOVA_LICENSE_KEY=ZNV-... SCHOOL_ID=TRS-001 \
#   SCHOOL_HOST=www.highschool1.zenova.test SCHOOL_HOST_ALIAS=highschool1.zenova.test \
#   bash install.sh
#
# Optional:
#   SCHOOL_HOST / SCHOOL_HOST_ALIAS  friendly web name(s) for this school (empty = IP only)
#   ZENOVA_AUTHORITY_URLS            ordered authority URLs (stable name first, LAN fallback second)
#   CC_HOST_IP                       LAN IP of the Control Center (adds container hosts entries
#                                    so the name works even when LAN DNS is down)
set -euo pipefail

cd "$(dirname "$0")"

# Machine role guard (Round 3): the customer installer belongs on the SCHOOL
# server only. Marker: /etc/zenova-role = S (root), ~/.zenova-role bootstrap.
{ _zf="${ZENOVA_ROLE_FILE:-}"; if [ -z "$_zf" ]; then
    if [ -r /etc/zenova-role ]; then _zf=/etc/zenova-role; elif [ -r "${HOME:-/root}/.zenova-role" ]; then _zf="${HOME:-/root}/.zenova-role"; fi
  fi
  _zr="$( [ -n "$_zf" ] && [ -r "$_zf" ] && tr -d '[:space:]' < "$_zf" | head -c 8 || true )"
  echo "[zenova-guard] host=$(hostname) user=$(whoami) role=${_zr:-none} required=S"
  if [ "$_zr" != "S" ]; then
    if [ -z "$_zr" ] && [ "${ZENOVA_ALLOW_UNMARKED:-0}" = "1" ]; then echo "[WARN] no role marker; continuing (ZENOVA_ALLOW_UNMARKED=1, test only)"
    elif [ -z "$_zr" ]; then echo "ERROR: no machine role marker. Run as root: echo S | sudo tee /etc/zenova-role" >&2; exit 3
    else echo "ERROR: this installer belongs to the school server (S), but this machine is marked '$_zr'." >&2; exit 3; fi
  fi; }
BLUE='\033[0;34m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
say()  { printf "${BLUE}==>${NC} %s\n" "$1"; }
ok()   { printf "${GREEN}  OK${NC} %s\n" "$1"; }
warn() { printf "${YELLOW}  !${NC}  %s\n" "$1"; }
die()  { printf "${RED}ERROR${NC} %s\n" "$1" >&2; exit 1; }

say "ZENOVA School ERP installer"

# ── 1. Prerequisites ────────────────────────────────────────────────
command -v docker >/dev/null 2>&1 || die "Docker is not installed. See https://docs.docker.com/engine/install/ubuntu/"
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is not installed (docker compose version failed)."
ok "Docker $(docker --version | awk '{print $3}' | tr -d ,) and Compose are installed"

RAM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 0)
[ "$RAM_MB" -ge 3500 ] || warn "This server has ${RAM_MB} MB RAM. 4 GB is the supported minimum."
DISK_GB=$(df -BG . | awk 'NR==2 {gsub("G","",$4); print $4}')
[ "${DISK_GB:-0}" -ge 15 ] || warn "Only ${DISK_GB} GB free. 20 GB is recommended for a year of data."

# A wrong clock breaks licence checks and audit timestamps. NTP must be active.
if command -v timedatectl >/dev/null 2>&1; then
    timedatectl show -p NTPSynchronized --value 2>/dev/null | grep -q yes \
        && ok "Server clock is synchronised (NTP)" \
        || warn "Server clock is not synchronised. Run: sudo timedatectl set-ntp true"
fi

# ── 2. Images ───────────────────────────────────────────────────────
VERSION_DEFAULT=$(ls zenova-backend-*.tar.gz 2>/dev/null | head -1 | sed -E 's/.*zenova-backend-(.*)\.tar\.gz/\1/' || true)
VERSION="${ZENOVA_VERSION:-${VERSION_DEFAULT:-1.0.0}}"
say "Loading images for version ${VERSION}"
for role in backend frontend; do
    tarfile="zenova-${role}-${VERSION}.tar.gz"
    image="zenova/${role}:${VERSION}"
    if [ -f "$tarfile" ]; then
        gunzip -c "$tarfile" | docker load >/dev/null
        ok "loaded ${tarfile}"
    elif docker image inspect "$image" >/dev/null 2>&1; then
        ok "${image} already loaded"
    else
        die "${tarfile} is missing from this directory and ${image} is not loaded. The package is incomplete."
    fi
done

# ── 3. Configuration ────────────────────────────────────────────────
if [ -f .env ]; then
    say ".env already exists — keeping it"
else
    say "Writing .env with new secrets"
    LICENSE_SERVER="${ZENOVA_LICENSE_SERVER:-}"
    LICENSE_KEY="${ZENOVA_LICENSE_KEY:-}"
    SCHOOL="${SCHOOL_ID:-}"

    if [ -t 0 ] && [ -z "$LICENSE_SERVER" ]; then
        read -r -p "  Control Center address (e.g. https://cc.example.com): " LICENSE_SERVER
    fi
    if [ -t 0 ] && [ -z "$LICENSE_KEY" ]; then
        read -r -p "  Licence key for this school (ZNV-...): " LICENSE_KEY
    fi
    if [ -t 0 ] && [ -z "$SCHOOL" ]; then
        read -r -p "  School code (e.g. TSR-001): " SCHOOL
    fi

    SCHOOL_HOST_VAL="${SCHOOL_HOST:-}"
    SCHOOL_ALIAS_VAL="${SCHOOL_HOST_ALIAS:-}"
    AUTHORITY_URLS_VAL="${ZENOVA_AUTHORITY_URLS:-}"
    CC_HOST_IP_VAL="${CC_HOST_IP:-}"
    if [ -t 0 ] && [ -z "$SCHOOL_HOST_VAL" ]; then
        read -r -p "  School web name (e.g. www.highschool1.zenova.test; empty = IP only): " SCHOOL_HOST_VAL
    fi

    PUBLIC_HOST="${PUBLIC_HOST:-${SCHOOL_HOST_VAL:-$(hostname -I 2>/dev/null | awk '{print $1}')}}"
    [ -n "$PUBLIC_HOST" ] || PUBLIC_HOST=localhost

    umask 077
    {
        echo "# ZENOVA configuration — generated $(date -u +%Y-%m-%dT%H:%M:%SZ)"
        echo "SECRET_KEY=$(openssl rand -hex 32)"
        echo "DB_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)"
        echo "REDIS_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)"
        echo "SYNC_SECRET=$(openssl rand -hex 32)"
        echo "ZENOVA_LICENSE_SERVER=${LICENSE_SERVER}"
        echo "ZENOVA_LICENSE_KEY=${LICENSE_KEY}"
        echo "SCHOOL_ID=${SCHOOL}"
        echo "ZENOVA_VERSION=${VERSION}"
        # The package folder is named zenova-1.0.0; a dot is not allowed in a
        # Compose project name, so the project is pinned here. A second school
        # on the same Docker host must pass a different COMPOSE_PROJECT_NAME or
        # it would share (and recreate) the first school's containers/volumes.
        echo "COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-zenova}"
        echo "PUBLIC_HOST=${PUBLIC_HOST}"
        echo "SCHOOL_HOST=${SCHOOL_HOST_VAL}"
        echo "SCHOOL_HOST_ALIAS=${SCHOOL_ALIAS_VAL}"
        echo "ZENOVA_AUTHORITY_URLS=${AUTHORITY_URLS_VAL}"
        echo "CC_HOST_IP=${CC_HOST_IP_VAL}"
        echo "HTTP_PORT=${HTTP_PORT:-80}"
        echo "HTTPS_PORT=${HTTPS_PORT:-443}"
        echo "MASTER_SETUP_KEY=${MASTER_SETUP_KEY:-}"
        if [ -n "$CC_HOST_IP_VAL" ] && [ -n "$AUTHORITY_URLS_VAL" ]; then
            echo "COMPOSE_FILE=docker-compose.yml:docker-compose.names.yml"
        fi
    } > .env
    ok ".env written (mode 600)"
fi

# ── 3b. Names: nginx server_name + container hosts fallback ─────────
SCHOOL_HOST_VAL=$(grep -E '^SCHOOL_HOST=' .env | cut -d= -f2- 2>/dev/null || true)
SCHOOL_ALIAS_VAL=$(grep -E '^SCHOOL_HOST_ALIAS=' .env | cut -d= -f2- 2>/dev/null || true)
AUTHORITY_URLS_VAL=$(grep -E '^ZENOVA_AUTHORITY_URLS=' .env | cut -d= -f2- 2>/dev/null || true)
CC_HOST_IP_VAL=$(grep -E '^CC_HOST_IP=' .env | cut -d= -f2- 2>/dev/null || true)
if [ -f nginx.conf.tmpl ]; then
    NGINX_HOST="${SCHOOL_HOST_VAL:-_}"
    ALIAS_BLOCK=""
    if [ -n "$SCHOOL_HOST_VAL" ] && [ -n "$SCHOOL_ALIAS_VAL" ] && [ "$SCHOOL_ALIAS_VAL" != "$SCHOOL_HOST_VAL" ]; then
        ALIAS_BLOCK="    server {
        listen 443 ssl http2;
        server_name ${SCHOOL_ALIAS_VAL};
        ssl_certificate /etc/nginx/ssl/fullchain.pem;
        ssl_certificate_key /etc/nginx/ssl/privkey.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        return 301 https://${SCHOOL_HOST_VAL}\$request_uri;
    }"
    fi
    awk -v host="$NGINX_HOST" -v ab="$ALIAS_BLOCK" '{
        gsub(/\{\{SCHOOL_HOST\}\}/, host)
        if ($0 ~ /\{\{ALIAS_SERVER_BLOCK\}\}/) { print ab; next }
        print
    }' nginx.conf.tmpl > nginx.conf
    ok "nginx.conf rendered (server_name ${NGINX_HOST})"
fi
# Container-level hosts fallback for the authority names when LAN DNS is down.
if [ -n "$CC_HOST_IP_VAL" ] && [ -n "$AUTHORITY_URLS_VAL" ]; then
    {
        echo "# Generated by install.sh — host fallback for the Control Center names."
        echo "services:"
        echo "  backend:"
        echo "    extra_hosts:"
        printf '%s' "$AUTHORITY_URLS_VAL" | tr ',' '\n' | sed -E 's#^[A-Za-z]+://##; s#[:/].*$##' \
            | awk -v ip="$CC_HOST_IP_VAL" 'NF && !seen[$0]++ { printf "      - \"%s:%s\"\n", $0, ip }'
    } > docker-compose.names.yml
    if ! grep -q '^COMPOSE_FILE=' .env; then
        echo "COMPOSE_FILE=docker-compose.yml:docker-compose.names.yml" >> .env
    fi
    ok "docker-compose.names.yml written (authority names -> ${CC_HOST_IP_VAL})"
fi

# ── 4. Certificate ──────────────────────────────────────────────────
if [ ! -f ssl/fullchain.pem ] || [ ! -f ssl/privkey.pem ]; then
    command -v openssl >/dev/null 2>&1 || die "openssl is not installed. Run: sudo apt-get install -y openssl"
    say "Creating a self-signed certificate (replace it with a real one for a public domain)"
    mkdir -p ssl
    PUBLIC_HOST=$(grep -E '^PUBLIC_HOST=' .env | cut -d= -f2)
    SAN="DNS:${PUBLIC_HOST:-localhost},IP:127.0.0.1"
    case "${PUBLIC_HOST:-}" in ''|*[!0-9.]*) ;; *) SAN="${SAN},IP:${PUBLIC_HOST}" ;; esac
    if [ -n "${SCHOOL_HOST_VAL:-}" ] && [ "$SCHOOL_HOST_VAL" != "$PUBLIC_HOST" ]; then
        SAN="${SAN},DNS:${SCHOOL_HOST_VAL}"
    fi
    if [ -n "${SCHOOL_ALIAS_VAL:-}" ]; then
        SAN="${SAN},DNS:${SCHOOL_ALIAS_VAL}"
    fi
    if ! openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
        -keyout ssl/privkey.pem -out ssl/fullchain.pem \
        -subj "/CN=${PUBLIC_HOST:-localhost}" \
        -addext "subjectAltName=${SAN}" >/dev/null 2>&1; then
        die "Could not create the certificate. Place fullchain.pem and privkey.pem in ./ssl by hand."
    fi
    chmod 600 ssl/privkey.pem
    ok "certificate created for ${PUBLIC_HOST:-localhost}"
else
    ok "certificate already present"
fi

# ── 5. Start ────────────────────────────────────────────────────────
say "Starting the stack (first start runs the database migrations)"
docker compose up -d

say "Waiting for the API to answer (up to 3 minutes)"
for _ in $(seq 1 36); do
    if docker compose exec -T backend curl -fsS http://localhost:8000/api/v1/health/live >/dev/null 2>&1; then
        ok "API is up"
        break
    fi
    sleep 5
done
docker compose exec -T backend curl -fsS http://localhost:8000/api/v1/health/live >/dev/null 2>&1 \
    || die "The API did not start. Read the log: docker compose logs backend"

# ── 6. Next step ────────────────────────────────────────────────────
PUBLIC_HOST=$(grep -E '^PUBLIC_HOST=' .env | cut -d= -f2)
HTTPS_PORT=$(grep -E '^HTTPS_PORT=' .env | cut -d= -f2)
HTTPS_PORT=${HTTPS_PORT:-443}
HTTPS_PORT_SUFFIX=""
[ "$HTTPS_PORT" = "443" ] || HTTPS_PORT_SUFFIX=":${HTTPS_PORT}"
if [ -n "${SCHOOL_HOST_VAL:-}" ]; then
    BASE_URL="https://${SCHOOL_HOST_VAL}${HTTPS_PORT_SUFFIX}"
else
    BASE_URL="https://${PUBLIC_HOST:-localhost}${HTTPS_PORT_SUFFIX}"
fi
cat <<DONE

  ZENOVA is running.

    Open:      ${BASE_URL}/
    Setup:     ${BASE_URL}/installer/school
    Licence:   enter the licence key from .env at the setup step
    Logs:      docker compose logs -f backend
    Status:    docker compose ps

  The certificate is self-signed, so the browser shows a warning once.
  Put a real certificate in ./ssl (fullchain.pem + privkey.pem) to remove it.

DONE
