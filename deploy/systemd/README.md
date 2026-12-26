# ZENOVA boot + watchdog units

- `zenova.service` — template: brings a compose stack up on boot
  (`sudo sed "s|__STACK_DIR__|<dir>|" zenova.service | sudo tee /etc/systemd/system/zenova.service`).
- `zenova-watchdog.sh` + `zenova-watchdog.service` + `zenova-watchdog.timer` —
  every 2 minutes it GETs the health endpoint; after 3 consecutive failures it
  runs `docker compose up -d` in the project directory and logs one line.
  Install: copy the script to `/usr/local/bin/`, create the service with the
  health URL and project dir as arguments, enable the timer.
- Containers already carry `restart: unless-stopped`, so they return after a
  reboot even without these units; the units add reconciliation and recovery.
