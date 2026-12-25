#!/usr/bin/env bash
# ============================================================================
# TEST ONLY — NOT PART OF PRODUCTION.
# ----------------------------------------------------------------------------
# A production ZENOVA server is ONE stack on ONE IP:
#     bash deploy/deploy.sh school        # .env.vps + docker-compose.vps.yml
# This script builds a two-stack/two-IP TEST host and refuses to run unless
# ZENOVA_TWO_IP=1 is set. It also refuses on a host that already serves a
# stack bound to 0.0.0.0:80/443 (the production layout), because a two-IP
# layout requires that stack to give up 0.0.0.0 — i.e. a production change.
# Use a separate machine (VM) for two-IP testing.
# ============================================================================
# ZENOVA Two-IP host setup — one physical server, two ZENOVA identities:
#   SCHOOL side  -> SCHOOL_IP (default 192.168.1.6)   docker-compose.vps.yml  + .env.school
#   ORG side     -> ORG_IP    (default 192.168.1.101) docker-compose.org.yml  + .env.org
#
# Automates the safe phases of ZENOVA_TWO_IP_SETUP_PLAN.md:
#   preflight (phase 1-2 checks) -> env files -> SSL certs -> ufw (phase 4)
#   -> both stacks up (phase 5-6) -> migrations -> validation (phase 10)
# Netplan (phase 3) is NEVER automated — changing network config remotely can
# cut you off; this script only verifies the IPs exist and prints instructions.
#
# Usage (from the deploy directory on the TEST host, as root):
#   ZENOVA_TWO_IP=1 bash two-ip-setup.sh [--skip-ufw] [--install-systemd] [--no-up]
# Env overrides: SCHOOL_IP=... ORG_IP=... SKIP_UFW=1
# Flags:
#   --force                proceed without ZENOVA_TWO_IP=1 (not recommended)
#   --allow-shared-host    proceed even though a 0.0.0.0:80/443 stack is running here
set -euo pipefail

cd "$(dirname "$0")"

SCHOOL_IP="${SCHOOL_IP:-192.168.1.6}"
ORG_IP="${ORG_IP:-192.168.1.101}"
LAN_SUBNET="${LAN_SUBNET:-192.168.1.0/24}"
INSTALL_SYSTEMD=0
NO_UP=0
FORCE=0
ALLOW_SHARED_HOST=0

for arg in "$@"; do
  case "$arg" in
    --skip-ufw) SKIP_UFW=1 ;;
    --install-systemd) INSTALL_SYSTEMD=1 ;;
    --no-up) NO_UP=1 ;;
    --force) FORCE=1 ;;
    --allow-shared-host) ALLOW_SHARED_HOST=1 ;;
    *) echo "Unknown argument: $arg"; exit 2 ;;
  esac
done
SKIP_UFW="${SKIP_UFW:-0}"

log()  { printf '\n\033[1;36m=== %s ===\033[0m\n' "$*"; }
ok()   { printf '  \033[0;32mOK:\033[0m %s\n' "$*"; }
warn() { printf '  \033[0;33mWARN:\033[0m %s\n' "$*"; }
die()  { printf '  \033[0;31mFAIL:\033[0m %s\n' "$*" >&2; exit 1; }
refuse() { printf '\033[0;31mREFUSING:\033[0m %s\n' "$*" >&2; exit 2; }

# ---------------------------------------------------------------------------
# Gate 1 — test-only opt-in. Production never runs this script.
# ---------------------------------------------------------------------------
if [ "${ZENOVA_TWO_IP:-0}" != "1" ] && [ "$FORCE" != "1" ]; then
  refuse "two-ip-setup.sh is TEST-ONLY scaffolding, not a production deploy."
  echo "  Production (one stack, one IP):  bash deploy/deploy.sh school" >&2
  echo "  Two-IP TEST host only:           ZENOVA_TWO_IP=1 bash $0" >&2
  echo "  Override the gate:               bash $0 --force    (not recommended)" >&2
fi

log "ZENOVA two-IP setup — school ${SCHOOL_IP} / org ${ORG_IP}"

# ---------------------------------------------------------------------------
# Gate 2 — host safety. Refuse on a host already serving the production layout
# (a stack bound to 0.0.0.0:80/443). Two IPs on one interface need that stack to
# give up 0.0.0.0, which is a production change; those belong on separate hosts.
# ---------------------------------------------------------------------------
wide_bind="$(docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null \
  | grep -E '0\.0\.0\.0:(80|443)->' | awk '{print $1}' | head -3 | tr '\n' ' ' || true)"
if [ -n "$wide_bind" ]; then
  if [ "$ALLOW_SHARED_HOST" = "1" ]; then
    warn "a stack is bound to 0.0.0.0:80/443 here (${wide_bind% }) — continuing because --allow-shared-host was given."
    warn "the two-IP org stack cannot take :80/:443 until that stack stops binding all interfaces."
  else
    refuse "this host already serves a single-IP production stack (${wide_bind% })."
    echo "  A two-IP host must be a separate machine/VM — running it here would require" >&2
    echo "  changing the production stack's nginx bind from 0.0.0.0 to a single IP." >&2
    echo "  Override anyway: bash $0 --allow-shared-host   (only on a throwaway host)" >&2
  fi
fi

# ---------------------------------------------------------------------------
# Phase 1-2 preflight: docker, images, and that BOTH IPs live on this host
# ---------------------------------------------------------------------------
command -v docker >/dev/null || die "docker not found"
docker info >/dev/null 2>&1 || die "docker daemon not reachable"

for img in zenova/backend:latest zenova/frontend:latest; do
  if docker image inspect "$img" >/dev/null 2>&1; then
    ok "image present: $img"
  else
    for tgz in zenova-backend-*.tar.gz zenova-frontend-*.tar.gz; do
      [ -f "$tgz" ] || continue
      echo "  loading $tgz ..."
      docker load < "$tgz"
    done
    docker image inspect "$img" >/dev/null 2>&1 \
      || die "image $img missing (place its tar.gz in $(pwd) or build+load manually)"
    ok "image loaded: $img"
  fi
done

for ip in "$SCHOOL_IP" "$ORG_IP"; do
  if ip -4 addr show | grep -qw "$ip"; then
    ok "IP assigned: $ip"
  else
    warn "IP $ip is NOT assigned to any interface."
    echo "  Add it in /etc/netplan/*.yaml (phase 3 of ZENOVA_TWO_IP_SETUP_PLAN.md), e.g.:"
    echo "    addresses: [${ip}/24]   # alongside the existing primary"
    echo "  then: sudo netplan apply   (run from the CONSOLE, not over SSH)"
    die "netplan config required first"
  fi
done

# ---------------------------------------------------------------------------
# Env files (phase 5/6 inputs) — generate from examples, never overwrite
# ---------------------------------------------------------------------------
gen_env() { # $1 = example, $2 = target
  if [ -f "$2" ]; then ok "$2 exists (kept as-is)"; return 0; fi
  [ -f "$1" ] || die "missing template $1"
  command -v openssl >/dev/null || die "openssl required for secret generation"
  sed -e "s|192.168.1.6|$SCHOOL_IP|g" \
      -e "s|192.168.1.101|$ORG_IP|g" \
      -e "s|CHANGE_ME_DB_PASSWORD_32_CHARS_MIN|$(openssl rand -hex 24)|" \
      -e "s|CHANGE_ME_REDIS_PASSWORD_32_CHARS|$(openssl rand -hex 24)|" \
      -e "s|CHANGE_ME_SECRET_KEY_64_CHARS_MIN|$(openssl rand -hex 32)|" \
      -e "s|CHANGE_ME_SHARED_SYNC_SECRET|$(openssl rand -hex 32)|" \
      -e "s|CHANGE_ME_MASTER_SETUP_KEY|$(openssl rand -hex 24)|" \
      "$1" > "$2"
  chmod 600 "$2"
  ok "generated $2 (secrets randomized)"
}
gen_env .env.school.example .env.school
gen_env .env.org.example    .env.org

# The sync/heartbeat secret MUST match on both sides (school signs, org verifies).
S1="$(grep -E '^SYNC_SECRET=' .env.school | cut -d= -f2-)"
S2="$(grep -E '^SYNC_SECRET=' .env.org    | cut -d= -f2-)"
if [ -n "$S1" ] && [ "$S1" = "$S2" ]; then
  ok "SYNC_SECRET matches across .env.school / .env.org"
else
  die "SYNC_SECRET differs or empty — copy the SAME value into both env files"
fi

# ---------------------------------------------------------------------------
# SSL certs (one self-signed pair per stack; replace with real certs later)
# ---------------------------------------------------------------------------
ensure_cert() { # $1 = dir, $2 = CN
  if [ -f "$1/fullchain.pem" ]; then ok "cert exists in $1/"; return 0; fi
  mkdir -p "$1"
  docker run --rm -v "$PWD/$1:/certs" alpine:3.20 sh -c "
    apk add openssl >/dev/null 2>&1
    openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
      -keyout /certs/privkey.pem -out /certs/fullchain.pem \
      -subj '/CN=$2/O=ZENOVA/C=ET'"
  ok "self-signed cert generated for $2 in $1/"
}
ensure_cert ssl     "$SCHOOL_IP"
ensure_cert ssl-org "$ORG_IP"

# ---------------------------------------------------------------------------
# Firewall (phase 4) — optional, off by default flag: SKIP_UFW=1
# NOTE: enabling ufw can drop SSH; we allow OpenSSH first.
# ---------------------------------------------------------------------------
if [ "$SKIP_UFW" = "1" ]; then
  warn "ufw skipped (SKIP_UFW=1)"
elif command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null 2>&1 || ufw allow 22/tcp
  ufw allow from "$LAN_SUBNET" to "$SCHOOL_IP" port 80,443 proto tcp
  ufw allow from "$LAN_SUBNET" to "$ORG_IP"    port 80,443 proto tcp
  ufw deny 8000,8001,3000,3001,5432,5433,6379,6380/tcp >/dev/null
  ufw --force enable >/dev/null
  ok "ufw: 80/443 open to $LAN_SUBNET on both IPs, internal ports denied, SSH preserved"
else
  warn "ufw not installed — skipping (internal services are compose-internal anyway)"
fi

# ---------------------------------------------------------------------------
# Bring up both stacks (phase 5-6) + migrations
# ---------------------------------------------------------------------------
if [ "$NO_UP" = "0" ]; then
  log "Starting SCHOOL stack (${SCHOOL_IP})"
  docker compose -f docker-compose.vps.yml --env-file .env.school up -d
  log "Starting ORG stack (${ORG_IP})"
  docker compose -f docker-compose.org.yml --env-file .env.org up -d

  log "Waiting for DBs, then running migrations"
  sleep 5
  docker compose -f docker-compose.vps.yml --env-file .env.school exec -T db \
    pg_isready -U "$(grep -E '^DB_USER=' .env.school | cut -d= -f2-)"
  docker compose -f docker-compose.vps.yml --env-file .env.school exec -T backend \
    alembic upgrade head || warn "school migration exit code $? — check: docker compose -f docker-compose.vps.yml --env-file .env.school logs backend"
  docker compose -f docker-compose.org.yml --env-file .env.org exec -T backend \
    alembic upgrade head || warn "org migration exit code $? — check: docker compose -f docker-compose.org.yml --env-file .env.org logs backend"
else
  warn "--no-up: skipping container start + migrations (validating running stacks only)"
fi

# ---------------------------------------------------------------------------
# Optional: systemd units (phase 9), WorkingDirectory pointed at this dir
# ---------------------------------------------------------------------------
if [ "$INSTALL_SYSTEMD" = "1" ]; then
  [ "$(id -u)" = "0" ] || die "--install-systemd requires root"
  HERE="$(pwd)"
  for svc in school org; do
    sed "s|/home/p/deploy-${svc}|${HERE}|" "systemd/zenova-${svc}.service" \
      > "/etc/systemd/system/zenova-${svc}.service"
  done
  systemctl daemon-reload
  systemctl enable --now zenova-school zenova-org
  ok "systemd units installed + enabled (zenova-school, zenova-org)"
fi

# ---------------------------------------------------------------------------
# Validation (phase 10)
# ---------------------------------------------------------------------------
log "Validation"

check() { # $1 = label, $2 = expected substring, $3 = curl command
  if out="$(eval "$3" 2>/dev/null)" && printf '%s' "$out" | grep -q "$2"; then
    ok "$1"
  else
    warn "$1 — got: ${out:-<empty>}"
  fi
}

sleep 8  # first /health/live can take ~6-10s (license cloud fallback)

check "school health  https://${SCHOOL_IP}" alive \
  "curl -ks https://${SCHOOL_IP}/api/v1/health/live"
check "org health     https://${ORG_IP}"    alive \
  "curl -ks https://${ORG_IP}/api/v1/health/live"
check "org license contract /license/ping" '"status":"ok"' \
  "curl -ks https://${ORG_IP}/api/v1/license/ping"
check "school runtime-config mode" "'school'" \
  "curl -ks https://${SCHOOL_IP}/runtime-config.js"
check "org runtime-config mode"    "'org'"    \
  "curl -ks https://${ORG_IP}/runtime-config.js"

# Cross-access guard (phase 10): the school IP must NOT serve org routes and
# vice versa. APP_MODE redirects make these 307s; any other outcome is wrong.
code="$(curl -ks -o /dev/null -w '%{http_code}' "https://${SCHOOL_IP}/super-admin/login")"
if [ "$code" = "307" ]; then
  ok "school IP blocks /super-admin/login (307 redirect)"
else
  warn "school IP /super-admin/login returned HTTP $code (expected 307)"
fi
code="$(curl -ks -o /dev/null -w '%{http_code}' "https://${ORG_IP}/login")"
if [ "$code" = "307" ]; then
  ok "org IP blocks /login (307 redirect)"
else
  warn "org IP /login returned HTTP $code (expected 307)"
fi

# Container health, as compose sees it
for proj in "docker-compose.vps.yml:.env.school:school" "docker-compose.org.yml:.env.org:org"; do
  file="${proj%%:*}"; rest="${proj#*:}"; envf="${rest%%:*}"; name="${rest#*:}"
  unhealthy="$(docker compose -f "$file" --env-file "$envf" ps --format '{{.Name}} {{.Health}}' 2>/dev/null \
    | awk '$2 != "" && $2 != "healthy" && $2 != "starting" {print $1"="$2}')"
  if [ -z "$unhealthy" ]; then
    ok "$name stack containers healthy"
  else
    warn "$name stack unhealthy containers: $unhealthy"
  fi
done

log "Setup complete"
echo "  School UI : https://${SCHOOL_IP}/login"
echo "  Org UI    : https://${ORG_IP}/super-admin/login"
echo ""
echo "  Master setup keys (needed at the installer — store them safely):"
echo "    school: $(grep -E '^MASTER_SETUP_KEY=' .env.school | cut -d= -f2-)"
echo "    org   : $(grep -E '^MASTER_SETUP_KEY=' .env.org | cut -d= -f2-)"
echo ""
echo "  Reboot survival: enable the systemd units (bash two-ip-setup.sh --install-systemd)"
echo "  or verify 'docker compose up -d' startup, then run: sudo reboot && re-run this script with --no-up"
echo "  Full checklist: ZENOVA_TWO_IP_SETUP_PLAN.md phase 10."
