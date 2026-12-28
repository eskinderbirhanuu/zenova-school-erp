#!/usr/bin/env bash
# Owner script (U, hostname "john"):
# Keep ONLY 192.168.1.240 on U and stop the DHCP address on U.
#
# Cause: systemd-networkd is enabled with
# /run/systemd/network/zzzz-dracut-default.network (DHCP=yes for every
# non-loopback link). That DHCP client gets a router-pool address:
#   2026-12-28 08:23 EAT -> 192.168.1.6 (clash with S)
#   2026-12-28 11:23 EAT -> 192.168.1.5 (after U reboot)
# while NetworkManager profile "xo" holds the static 192.168.1.240/24.
#
# Run on U:  sudo bash /home/john/fb-fix-ip6.sh
# If SSH drops at step 3, reconnect to 192.168.1.240 as john and run step 4/5.
set -euo pipefail

IFACE="wlx607072458af5"
CON="xo"
GW="192.168.1.1"
DNS="192.168.1.1 8.8.8.8 1.1.1.1"
NETPLAN_YAML="/etc/netplan/90-NM-dda8966d-829a-49a5-88bd-7b5a60e7a22e.yaml"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this script with sudo: sudo bash $0" >&2
  exit 1
fi

trap '' HUP

umask 077
BK="/home/john/fb-ip6-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BK"
if [ -f "$NETPLAN_YAML" ]; then cp -a "$NETPLAN_YAML" "$BK/"; fi
ip -br -4 addr > "$BK/ip-before.txt"
ip route > "$BK/route-before.txt"
nmcli -f ipv4 con show "$CON" > "$BK/nmcli-xo-ipv4-before.txt" 2>&1 || true
chmod -R go-rwx "$BK"
echo "Backup saved (root-only): $BK"

echo "== 1/5: Add gateway and DNS to static NetworkManager profile '$CON'"
nmcli con mod "$CON" ipv4.gateway "$GW" ipv4.dns "$DNS"

echo "== 2/5: Stop and disable systemd-networkd (the DHCP client that adds a pool address)"
systemctl disable --now \
  systemd-networkd.service \
  systemd-networkd.socket \
  systemd-networkd-varlink.socket \
  systemd-networkd-resolve-hook.socket \
  systemd-networkd-wait-online.service

echo "== 3/5: Re-apply profile '$CON' on $IFACE (SSH may drop briefly)"
nmcli device reapply "$IFACE" || true
sleep 2
# Drop any DHCP address left on the interface (e.g. 192.168.1.5 / .6). 192.168.1.240 stays.
for a in $(ip -4 -o addr show dev "$IFACE" | awk '{print $4}' | cut -d/ -f1); do
  if [ "$a" != "192.168.1.240" ]; then
    echo "Removing leftover address $a from $IFACE"
    ip addr del "$a/24" dev "$IFACE" || true
  fi
done
if ! ip route | grep -q "^default via $GW "; then
  echo "Reapply did not set the default route; reactivating '$CON'"
  nmcli con up "$CON" || true
  sleep 2
fi

echo "== 4/5: Resulting addresses on $IFACE (expect ONLY 192.168.1.240/24)"
ip -br -4 addr show "$IFACE"
echo
echo "== 5/5: Default route (expect via $GW ... src 192.168.1.240)"
ip route
echo
echo "networkd service enabled: $(systemctl is-enabled systemd-networkd.service 2>&1 || true)"
echo "networkd socket enabled:  $(systemctl is-enabled systemd-networkd.socket 2>&1 || true)"
echo "networkd service active:  $(systemctl is-active systemd-networkd.service 2>&1 || true)"
echo
echo "Quick checks:"
ping -c 2 "$GW" || true
curl -sk -o /dev/null -w 'https://127.0.0.1/ -> %{http_code}\n' https://127.0.0.1/ || true
