#!/usr/bin/env bash
# Render the dnsmasq config from deploy/names.env + LAN addresses.
#
#   CC_LAN_IP=<U LAN IP> SCHOOL_LAN_IP=<S LAN IP> [UPSTREAM_DNS=<resolver>] \
#     bash deploy/scripts/render-dnsmasq.sh deploy/names.env /path/to/dnsmasq.conf
#
# The output file is host-specific (it contains LAN addresses) and is NOT
# committed; deploy/names.env and the template are the tracked sources.
set -euo pipefail

NAMES_ENV="${1:?usage: render-dnsmasq.sh <names.env> <out.conf>}"
OUT="${2:?usage: render-dnsmasq.sh <names.env> <out.conf>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TEMPLATE="$HERE/../dnsmasq/zenova.conf.tmpl"

set -a
# shellcheck disable=SC1090
. "$NAMES_ENV"
set +a

: "${CC_HOST:?CC_HOST missing from names.env}"
: "${CC_HOST_ALIAS:?CC_HOST_ALIAS missing from names.env}"
: "${SCHOOL_HOST:?SCHOOL_HOST missing from names.env}"
: "${SCHOOL_HOST_ALIAS:?SCHOOL_HOST_ALIAS missing from names.env}"
: "${CC_LAN_IP:?Set CC_LAN_IP to the Control Center server LAN address}"
: "${SCHOOL_LAN_IP:?Set SCHOOL_LAN_IP to the school server LAN address}"
UPSTREAM_DNS="${UPSTREAM_DNS:-1.1.1.1}"

mkdir -p "$(dirname "$OUT")"
sed \
  -e "s/{{CC_HOST}}/${CC_HOST}/g" \
  -e "s/{{CC_HOST_ALIAS}}/${CC_HOST_ALIAS}/g" \
  -e "s/{{SCHOOL_HOST}}/${SCHOOL_HOST}/g" \
  -e "s/{{SCHOOL_HOST_ALIAS}}/${SCHOOL_HOST_ALIAS}/g" \
  -e "s/{{CC_IP}}/${CC_LAN_IP}/g" \
  -e "s/{{SCHOOL_IP}}/${SCHOOL_LAN_IP}/g" \
  -e "s/{{UPSTREAM_DNS}}/${UPSTREAM_DNS}/g" \
  "$TEMPLATE" > "$OUT"
# Optional second school on the same school server (Round 3: High School 2).
if [ -n "${SCHOOL2_HOST:-}" ] && [ -n "${SCHOOL2_HOST_ALIAS:-}" ]; then
  {
    printf 'address=/%s/%s\n' "$SCHOOL2_HOST" "$SCHOOL_LAN_IP"
    printf 'address=/%s/%s\n' "$SCHOOL2_HOST_ALIAS" "$SCHOOL_LAN_IP"
  } >> "$OUT"
fi
# Split-horizon for the public licence authority name: on the LAN the public
# name resolves straight to the Control Center, so a school keeps working
# without internet. Outside the LAN the same name is answered by Cloudflare.
if [ -n "${CC_PUBLIC_HOST:-}" ]; then
  printf 'address=/%s/%s\n' "$CC_PUBLIC_HOST" "$CC_LAN_IP" >> "$OUT"
fi
chmod 644 "$OUT"
echo "wrote $OUT ($(grep -c '^address=' "$OUT") names, upstream ${UPSTREAM_DNS})"
