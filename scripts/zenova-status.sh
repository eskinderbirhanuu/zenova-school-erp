#!/usr/bin/env bash
# Print OK/FAIL for each ZENOVA container on this host and for the given URLs.
#
#   cd ~/zenova-deploy && bash /path/to/zenova-status.sh https://www.control.zenova.test/api/v1/health/live
#
# Optional environment:
#   ZENOVA_CA_CERT   path to the local root certificate (deploy/certs/zenova-local-root.crt)
#                    When set, curl verifies TLS against it instead of skipping checks.
set -uo pipefail

FAIL=0
ok()   { printf 'OK    %s\n' "$1"; }
bad()  { printf 'FAIL  %s\n' "$1"; FAIL=1; }

if docker compose version >/dev/null 2>&1 && [ -f docker-compose.yml ]; then
  NAMES=$(docker compose ps --format '{{.Name}}' 2>/dev/null || true)
  if [ -z "$NAMES" ]; then
    bad "no containers for $(pwd) (docker compose ps is empty)"
  fi
  for c in $NAMES; do
    STATE=$(docker inspect -f '{{.State.Status}}{{if .State.Health}}/{{.State.Health.Status}}{{end}}' "$c" 2>/dev/null || echo missing)
    case "$STATE" in
      running|running/healthy) ok "container $c ($STATE)" ;;
      *) bad "container $c ($STATE)" ;;
    esac
  done
else
  echo "NOTE  no docker-compose.yml here — container checks skipped"
fi

CURL_ARGS=(-fsS --max-time 6 -o /dev/null)
if [ -n "${ZENOVA_CA_CERT:-}" ] && [ -f "${ZENOVA_CA_CERT}" ]; then
  CURL_ARGS+=(--cacert "${ZENOVA_CA_CERT}")
else
  CURL_ARGS+=(-k)
fi

for url in "$@"; do
  code=$(curl "${CURL_ARGS[@]}" -w '%{http_code}' "$url" 2>/dev/null || true)
  if [ -n "$code" ] && [ "$code" != "000" ]; then
    ok "GET $url (HTTP $code)"
  else
    bad "GET $url"
  fi
done

echo "---"
if [ "$FAIL" -eq 0 ]; then echo "RESULT: all checks OK"; else echo "RESULT: failures above"; fi
exit "$FAIL"
