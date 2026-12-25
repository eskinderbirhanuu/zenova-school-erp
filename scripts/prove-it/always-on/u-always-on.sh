#!/bin/bash
# Runs ON U (Control Center host) as root — installed through the approval tool.
set -euo pipefail

cat > /usr/local/sbin/zenova-watchdog.sh <<'EOF'
#!/bin/sh
# ZENOVA watchdog: if the Control Center health endpoint fails two checks in a row,
# bring the whole stack back with `docker compose up -d` (containers restart unless-stopped).
STATE=/run/zenova-watchdog.fail
URL=http://192.168.1.240:8080/api/v1/health/live
if curl -fsS -m 5 "$URL" >/dev/null 2>&1; then
  rm -f "$STATE"
  exit 0
fi
n=$(cat "$STATE" 2>/dev/null || echo 0)
n=$((n + 1))
echo "$n" > "$STATE"
if [ "$n" -ge 2 ]; then
  logger -t zenova-watchdog "health check failed $n times — running docker compose up -d"
  cd /home/john/zenova-deploy
  /usr/bin/docker compose up -d >>/var/log/zenova-watchdog.log 2>&1 || true
  rm -f "$STATE"
fi
exit 0
EOF
chmod 755 /usr/local/sbin/zenova-watchdog.sh

cat > /etc/systemd/system/zenova-watchdog.service <<'EOF'
[Unit]
Description=ZENOVA watchdog — one Control Center health check
After=zenova.service docker.service
Wants=zenova.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/zenova-watchdog.sh
EOF

cat > /etc/systemd/system/zenova-watchdog.timer <<'EOF'
[Unit]
Description=ZENOVA watchdog — run every minute

[Timer]
OnBootSec=2min
OnUnitActiveSec=1min
AccuracySec=10s
Persistent=true
Unit=zenova-watchdog.service

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now zenova.service zenova-dns-refresh.service zenova-watchdog.timer
systemctl start zenova-watchdog.service
sleep 1
echo "--- enabled ---"
systemctl is-enabled zenova.service zenova-dns-refresh.service zenova-watchdog.timer docker containerd || true
echo "--- watchdog timer ---"
systemctl list-timers --all --no-legend 'zenova*' || true
echo "--- watchdog service result ---"
systemctl show zenova-watchdog.service -p Result -p ExecMainStatus
echo "--- done ---"
