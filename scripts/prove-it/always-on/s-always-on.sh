#!/bin/bash
# Run ON S (school server, 192.168.1.6) as root:   sudo bash s-always-on.sh
# Installs a boot unit + watchdog for the existing school stack in /home/p/zenova-1.1.0.
set -euo pipefail
SCHOOL_DIR=/home/p/zenova-1.1.0

cat > /usr/local/sbin/zenova-school-watchdog.sh <<'WD'
#!/bin/sh
# If fewer than 5 containers of the school stack are running twice in a row, run docker compose up -d.
STATE=/run/zenova-school-watchdog.fail
DIR=/home/p/zenova-1.1.0
running=$(cd "$DIR" && /usr/bin/docker compose ps --status running --services 2>/dev/null | wc -l)
if [ "$running" -ge 5 ]; then rm -f "$STATE"; exit 0; fi
n=$(cat "$STATE" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$STATE"
if [ "$n" -ge 2 ]; then
  logger -t zenova-school-watchdog "only $running containers running — docker compose up -d"
  cd "$DIR" && /usr/bin/docker compose up -d >>/var/log/zenova-school-watchdog.log 2>&1 || true
  rm -f "$STATE"
fi
exit 0
WD
chmod 755 /usr/local/sbin/zenova-school-watchdog.sh

cat > /etc/systemd/system/zenova-school.service <<UNIT
[Unit]
Description=ZENOVA school stack (docker compose up -d) — $SCHOOL_DIR
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$SCHOOL_DIR
ExecStart=/usr/bin/docker compose up -d
ExecStop=/usr/bin/docker compose stop
ExecReload=/usr/bin/docker compose up -d --remove-orphans
TimeoutStartSec=300

[Install]
WantedBy=multi-user.target
UNIT

cat > /etc/systemd/system/zenova-school-watchdog.service <<'UNIT'
[Unit]
Description=ZENOVA school watchdog — one check
After=zenova-school.service docker.service
Wants=zenova-school.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/zenova-school-watchdog.sh
UNIT

cat > /etc/systemd/system/zenova-school-watchdog.timer <<'UNIT'
[Unit]
Description=ZENOVA school watchdog — run every minute

[Timer]
OnBootSec=3min
OnUnitActiveSec=1min
AccuracySec=10s
Persistent=true
Unit=zenova-school-watchdog.service

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now zenova-school.service zenova-school-watchdog.timer
systemctl start zenova-school-watchdog.service || true
echo "--- enabled ---"
systemctl is-enabled zenova-school.service zenova-school-watchdog.timer docker containerd || true
systemctl list-timers --all --no-legend 'zenova*' || true
echo "--- done: reboot now with: sudo reboot ---"
