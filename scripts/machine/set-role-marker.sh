#!/usr/bin/env bash
# Write the ZENOVA machine role marker: `U` (Control Center) or `S` (school).
#
#   echo U | sudo tee /etc/zenova-role     # recommended (root-owned)
#   bash scripts/machine/set-role-marker.sh U
#   bash scripts/machine/set-role-marker.sh S --user-fallback   # bootstrap as the login user
set -euo pipefail

ROLE="${1:?usage: set-role-marker.sh U|S [--user-fallback]}"
FALLBACK="${2:-}"
case "$ROLE" in
  U) NAME="Control Center (U)" ;;
  S) NAME="School ERP server (S)" ;;
  *) echo "ERROR: role must be U or S" >&2; exit 2 ;;
esac

if [ "$(id -u)" -eq 0 ]; then
  printf '%s\n' "$ROLE" > /etc/zenova-role
  chmod 644 /etc/zenova-role
  echo "wrote /etc/zenova-role = ${ROLE} (${NAME})"
  exit 0
fi

if [ "$FALLBACK" = "--user-fallback" ]; then
  printf '%s\n' "$ROLE" > "$HOME/.zenova-role"
  chmod 644 "$HOME/.zenova-role"
  echo "wrote (bootstrap, login user only) $HOME/.zenova-role = ${ROLE} (${NAME})"
  echo "Ask the server owner to make it permanent: echo ${ROLE} | sudo tee /etc/zenova-role"
  exit 0
fi

echo "BLOCKED: writing /etc/zenova-role needs root. Run on this host:" >&2
echo "  echo ${ROLE} | sudo tee /etc/zenova-role" >&2
exit 2
