#!/usr/bin/env bash
# ZENOVA machine-role guard. Source this file, then call `zenova_require_role U`
# or `zenova_require_role S` before any install, deploy, wipe or reset action.
#
# Role marker: /etc/zenova-role (exactly `U` or `S`, created by the server owner
# as root: `echo S | sudo tee /etc/zenova-role`).
# Until the root-owned marker exists, the guard also accepts the per-user
# bootstrap file `~/.zenova-role` (same content). Set ZENOVA_ROLE_FILE to test
# with another file. A wrong or missing marker makes the script REFUSE (exit 3).

zenova_machine_identity() {
  local host user os
  host="$(hostname 2>/dev/null || echo unknown)"
  user="$(whoami 2>/dev/null || echo unknown)"
  os="$(lsb_release -ds 2>/dev/null | tr -d '"' || uname -s)"
  printf 'hostname=%s user=%s os=%s' "$host" "$user" "$os"
}

zenova_role_file_used() {
  if [ -n "${ZENOVA_ROLE_FILE:-}" ]; then
    printf '%s' "$ZENOVA_ROLE_FILE"
  elif [ -r /etc/zenova-role ]; then
    printf '%s' /etc/zenova-role
  elif [ -r "${HOME:-/nonexistent}/.zenova-role" ]; then
    printf '%s' "${HOME}/.zenova-role"
  else
    printf '%s' /etc/zenova-role
  fi
}

zenova_current_role() {
  local f
  f="$(zenova_role_file_used)"
  if [ ! -r "$f" ]; then
    printf ''
    return 0
  fi
  tr -d '[:space:]' < "$f" | head -c 16
}

# zenova_require_role <U|S>
zenova_require_role() {
  local want="${1:?usage: zenova_require_role U|S}"
  local got f ident
  case "$want" in
    U|S) ;;
    *) echo "zenova-guard: invalid role '$want' (expected U or S)" >&2; return 3 ;;
  esac
  f="$(zenova_role_file_used)"
  got="$(zenova_current_role)"
  ident="$(zenova_machine_identity)"
  echo "[zenova-guard] ${ident} role=${got:-none} required=${want} (marker: ${f})"
  if [ "$got" != "$want" ]; then
    if [ -z "$got" ]; then
      echo "REFUSED: no machine role marker found. On the real server run as root:" >&2
      echo "  echo ${want} | sudo tee /etc/zenova-role" >&2
    else
      echo "REFUSED: this action belongs to machine ${want}, but this machine is marked ${got}." >&2
    fi
    return 3
  fi
  return 0
}
