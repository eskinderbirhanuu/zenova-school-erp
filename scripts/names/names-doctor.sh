#!/usr/bin/env bash
# ZENOVA names doctor (Linux: U, S, or any Linux client).
# Prints PASS/FAIL for the friendly `.test` names and names the likely reason
# when a check fails. Never prints secrets.
#
#   bash scripts/names/names-doctor.sh --dns-server 10.0.0.10 --cc-ip 10.0.0.10 --school-ip 10.0.0.20
#
# Options (LAN addresses have no defaults — take them from deploy/names.env,
# your .env, or your own notes):
#   --dns-server IP   Ask this DNS server directly (the dnsmasq on U). Without it
#                     the host's own resolver (and /etc/hosts) is used.
#   --cc-ip IP        Control Center LAN address (default: CC_LAN_IP from env)
#   --school-ip IP    School server LAN address (default: SCHOOL_LAN_IP from env)
#   --ca-file PEM     Local root CA certificate to trust for the HTTPS check.
#                     Without it the system trust store is used (the real test).
#   --names-file F    names.env (default: deploy/names.env next to this script)
#   --no-http         DNS + TCP + TLS only (skip HTTP status/redirect checks)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAMES_FILE="$HERE/../../deploy/names.env"
DNS_SERVER=""
CC_IP="${CC_LAN_IP:-}"
SCHOOL_IP="${SCHOOL_LAN_IP:-}"
CA_FILE=""
DO_HTTP=1

while [ $# -gt 0 ]; do
  case "$1" in
    --dns-server) DNS_SERVER="${2:?}"; shift 2 ;;
    --cc-ip) CC_IP="${2:?}"; shift 2 ;;
    --school-ip) SCHOOL_IP="${2:?}"; shift 2 ;;
    --ca-file) CA_FILE="${2:?}"; shift 2 ;;
    --names-file) NAMES_FILE="${2:?}"; shift 2 ;;
    --no-http) DO_HTTP=0; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

[ -r "$NAMES_FILE" ] || { echo "ERROR: names file not found: $NAMES_FILE" >&2; exit 2; }
set -a; . "$NAMES_FILE"; set +a
CC_HOST="${CC_HOST:?}"; CC_HOST_ALIAS="${CC_HOST_ALIAS:?}"
SCHOOL_HOST="${SCHOOL_HOST:?}"; SCHOOL_HOST_ALIAS="${SCHOOL_HOST_ALIAS:?}"

echo "== ZENOVA names doctor — host=$(hostname) user=$(whoami) os=$(lsb_release -ds 2>/dev/null || uname -s)"
echo "   dns-server=${DNS_SERVER:-<system resolver>} ca-file=${CA_FILE:-<system trust store>} names=${NAMES_FILE}"
echo "   ${CC_HOST} -> ${CC_IP:-<unknown>} | ${CC_HOST_ALIAS} -> ${CC_IP:-<unknown>} | ${SCHOOL_HOST} -> ${SCHOOL_IP:-<unknown>} | ${SCHOOL_HOST_ALIAS} -> ${SCHOOL_IP:-<unknown>}"
echo

PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); printf 'PASS  %-42s %s\n' "$1" "$2"; }
bad()  { FAIL=$((FAIL+1)); printf 'FAIL  %-42s %s\n' "$1" "$2"; }
why()  { printf '      likely reason: %s\n' "$1"; }

# resolve <name> -> prints IPv4 (first answer), returns 1 when no answer.
resolve() {
  local name="$1" out=""
  if [ -n "$DNS_SERVER" ]; then
    if command -v dig >/dev/null 2>&1; then
      out="$(dig +short +time=2 +tries=1 @"$DNS_SERVER" "$name" A 2>/dev/null | grep -E '^[0-9]+(\.[0-9]+){3}$' | head -1)"
    elif command -v nslookup >/dev/null 2>&1; then
      out="$(nslookup "$name" "$DNS_SERVER" 2>/dev/null | awk '/^Address: /{print $2}' | grep -E '^[0-9]+(\.[0-9]+){3}$' | tail -1)"
    else
      echo "ERROR: neither dig nor nslookup is installed" >&2; return 2
    fi
  else
    out="$(getent ahostsv4 "$name" 2>/dev/null | awk '{print $1}' | head -1)"
    if [ -z "$out" ] && command -v dig >/dev/null 2>&1; then
      out="$(dig +short +time=2 +tries=1 "$name" A 2>/dev/null | grep -E '^[0-9]+(\.[0-9]+){3}$' | head -1)"
    fi
  fi
  [ -n "$out" ] && { printf '%s' "$out"; return 0; }
  return 1
}

check_dns() {
  local name="$1" want="$2" got
  if [ -z "$want" ]; then
    bad "DNS $name" "no expected address configured (pass --cc-ip / --school-ip)"
    return
  fi
  if got="$(resolve "$name")"; then
    if [ "$got" = "$want" ]; then
      ok "DNS $name" "$got"
    else
      bad "DNS $name" "answers $got, expected $want"
      why "wrong static entry (dnsmasq conf / hosts) or another DNS server answered"
    fi
  else
    bad "DNS $name" "no answer (NXDOMAIN / timeout)"
    if [ -z "$DNS_SERVER" ]; then
      why "this device's resolver does not know .zenova.test names: router DHCP DNS is not U and no hosts entry; re-run with --dns-server <U-IP> or follow docs/NAMES_ON_EVERY_DEVICE.md"
    else
      why "dnsmasq on $DNS_SERVER has no address= line for $name, is stopped, or UDP/53 is blocked"
    fi
  fi
}

tcp_check() {
  local ip="$1" port="$2" label="$3"
  if timeout 3 bash -c "exec 3<>/dev/tcp/${ip}/${port}" 2>/dev/null; then
    ok "TCP $label ${ip}:${port}" "open"
  else
    bad "TCP $label ${ip}:${port}" "closed / filtered / host down"
    why "service not listening on 0.0.0.0:${port}, firewall drops port ${port}, or wrong --cc-ip/--school-ip"
  fi
}

# https_get <host> <ip> <path> -> "<http_code> <curl_exit> <location>"
https_get() {
  local host="$1" ip="$2" path="$3" ca_args=()
  [ -n "$CA_FILE" ] && ca_args=(--cacert "$CA_FILE")
  command -v curl >/dev/null 2>&1 || { echo "000 127 "; return; }
  local out rc code loc
  out="$(curl -sS -m 10 -o /dev/null -D - "${ca_args[@]}" --resolve "${host}:443:${ip}" "https://${host}${path}" 2>/dev/null)"
  rc=$?
  code="$(printf '%s
' "$out" | awk 'toupper($1) ~ /^HTTP\// {c=$2} END {print c}')"
  loc="$(printf '%s
' "$out" | awk 'tolower($1)=="location:" {print $2}' | tr -d '' | tail -1)"
  echo "${code:-000} ${rc} ${loc}"
}

tls_http_check() {
  local host="$1" ip="$2" label="$3" code rc loc
  if [ -z "$ip" ]; then
    bad "$label" "no address configured"; return
  fi
  read -r code rc loc <<< "$(https_get "$host" "$ip" /api/v1/health/live)"
  if [ "$rc" = "60" ] || [ "$rc" = "51" ]; then
    bad "$label" "TLS certificate NOT trusted (curl exit ${rc})"
    why "the local root CA is not imported on this device; import deploy/certs/zenova-local-root.crt (docs/NAMES_ON_EVERY_DEVICE.md)"
    return
  fi
  if [ "$rc" != "0" ]; then
    bad "$label" "HTTPS connection failed (curl exit ${rc})"
    why "port 443 closed, wrong IP for this name, or the web server is down"
    return
  fi
  ok "$label (TLS trusted, /api/v1/health/live)" "HTTP ${code}"
}

check_www_root() {
  local host="$1" ip="$2" label="$3" code rc loc
  [ -z "$ip" ] && return
  read -r code rc loc <<< "$(https_get "$host" "$ip" /)"
  if [ "$rc" = "0" ] && [ "${code:0:1}" = "2" -o "${code:0:1}" = "3" ]; then
    ok "HTTPS $label root" "HTTP ${code}${loc:+ -> ${loc}}"
  else
    bad "HTTPS $label root" "HTTP ${code:-000} (curl exit ${rc})"
    [ "$rc" = "60" ] && why "certificate not trusted (see above)"
  fi
}

check_alias_redirect() {
  local host="$1" ip="$2" www="$3" label="$4" code rc loc
  [ -z "$ip" ] && return
  read -r code rc loc <<< "$(https_get "$host" "$ip" /)"
  if [ "$rc" = "60" ] || [ "$rc" = "51" ]; then
    bad "$label" "TLS certificate NOT trusted (curl exit ${rc})"; return
  fi
  if [ "$code" = "301" ] || [ "$code" = "302" ] || [ "$code" = "307" ] || [ "$code" = "308" ]; then
    case "$loc" in
      *"$www"*) ok "$label" "HTTP ${code} -> ${loc}" ;;
      *) bad "$label" "HTTP ${code} redirects to unexpected '${loc}' (expected ${www})" ;;
    esac
  else
    bad "$label" "HTTP ${code:-000} (expected redirect to https://${www}/)"
  fi
}

echo "-- DNS"
check_dns "$CC_HOST" "$CC_IP"
check_dns "$CC_HOST_ALIAS" "$CC_IP"
check_dns "$SCHOOL_HOST" "$SCHOOL_IP"
check_dns "$SCHOOL_HOST_ALIAS" "$SCHOOL_IP"
[ -n "${SCHOOL2_HOST:-}" ] && check_dns "$SCHOOL2_HOST" "$SCHOOL_IP"
[ -n "${SCHOOL2_HOST_ALIAS:-}" ] && check_dns "$SCHOOL2_HOST_ALIAS" "$SCHOOL_IP"
echo

echo "-- TCP 80/443"
[ -n "$CC_IP" ] && { tcp_check "$CC_IP" 80 "control-center"; tcp_check "$CC_IP" 443 "control-center"; }
[ -n "$SCHOOL_IP" ] && { tcp_check "$SCHOOL_IP" 80 "school"; tcp_check "$SCHOOL_IP" 443 "school"; }
echo

if [ "$DO_HTTP" = "1" ]; then
  echo "-- HTTPS + trust + redirects"
  tls_http_check "$CC_HOST" "$CC_IP" "control-center www"
  check_www_root "$CC_HOST" "$CC_IP" "control-center www"
  check_alias_redirect "$CC_HOST_ALIAS" "$CC_IP" "$CC_HOST" "control-center alias redirect"
  if [ -n "$CC_IP" ]; then
    read -r code rc loc <<< "$(https_get "$CC_HOST_ALIAS" "$CC_IP" /api/v1/health/live)"
    if [ "$rc" = "0" ] && [ "$code" = "200" ]; then ok "control-center alias API failover" "HTTP 200"
    else bad "control-center alias API failover" "HTTP ${code:-000} (curl exit ${rc})"; why "alias must proxy /api/* directly (deploy/caddy/Caddyfile.control-center)"; fi
  fi
  tls_http_check "$SCHOOL_HOST" "$SCHOOL_IP" "school www"
  check_www_root "$SCHOOL_HOST" "$SCHOOL_IP" "school www"
  check_alias_redirect "$SCHOOL_HOST_ALIAS" "$SCHOOL_IP" "$SCHOOL_HOST" "school alias redirect"
  echo
fi

echo "== SUMMARY: PASS=${PASS} FAIL=${FAIL}"
[ "$FAIL" -eq 0 ]
