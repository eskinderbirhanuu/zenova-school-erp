#!/usr/bin/env bash
# Add or update the four ZENOVA `.test` names in /etc/hosts (Linux/macOS).
# Idempotent: running it twice does not duplicate lines. Backs up the file first.
#
#   sudo scripts/names/add-hosts-linux.sh <ControlCenter LAN IP> <School LAN IP>
#
# The hosts file is the fallback when LAN DNS (dnsmasq on the Control Center) is
# not reachable. The engine itself accepts these names because it is configured
# with the matching names (deploy/names.env).
set -euo pipefail

CC_IP="${1:?usage: add-hosts-linux.sh <ControlCenter LAN IP> <School LAN IP>}"
SCHOOL_IP="${2:?usage: add-hosts-linux.sh <ControlCenter LAN IP> <School LAN IP>}"
HOSTS="${HOSTS_FILE:-/etc/hosts}"

if [ "$(id -u)" -ne 0 ]; then
  echo "ERROR: run as root (sudo $0 <CC_IP> <SCHOOL_IP>)" >&2
  exit 1
fi

BACKUP="${HOSTS}.zenova-backup-$(date +%Y%m%d-%H%M%S)"
cp -p "$HOSTS" "$BACKUP"
echo "Backup written: $BACKUP"

NAMES='www\.control\.zenova\.test|control\.zenova\.test|www\.highschool1\.zenova\.test|highschool1\.zenova\.test'
TMP="$(mktemp)"
grep -Ev "^[[:space:]]*([0-9a-fA-F:.]+)[[:space:]]+(${NAMES})([[:space:]]|$)" "$HOSTS" > "$TMP" || true
if [ -s "$TMP" ] && [ -n "$(tail -c 1 "$TMP")" ]; then echo "" >> "$TMP"; fi
{
  echo "# ZENOVA .test names (managed by scripts/names/add-hosts-linux.sh)"
  printf '%s\t%s\n' "$CC_IP" "www.control.zenova.test"
  printf '%s\t%s\n' "$CC_IP" "control.zenova.test"
  printf '%s\t%s\n' "$SCHOOL_IP" "www.highschool1.zenova.test"
  printf '%s\t%s\n' "$SCHOOL_IP" "highschool1.zenova.test"
} >> "$TMP"
cat "$TMP" > "$HOSTS"
rm -f "$TMP"
echo "Updated $HOSTS:"
grep -E "zenova\.test" "$HOSTS" || true
