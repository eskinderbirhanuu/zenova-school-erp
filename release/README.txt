ZENOVA School ERP — Customer Package
====================================

This package installs a complete school ERP on one Ubuntu server.
It contains pre-built images. There is no source code in it.

CONTENTS
--------
  install.sh                      the installer (one command)
  docker-compose.yml              the services it starts
  .env.example                    every setting, documented
  nginx.conf                      HTTPS + API proxy
  zenova-backend-<version>.tar.gz
  zenova-frontend-<version>.tar.gz
  checksums.txt                   sha256 of every file

REQUIREMENTS
------------
  Ubuntu 22.04 or 24.04 (64-bit)
  Docker Engine 24+ with the Compose plugin
  4 GB RAM (8 GB recommended), 20 GB free disk
  One licence key and the Control Center address, from ZENOVA

INSTALL (about 10 minutes)
--------------------------
  1. Copy the package to the server and unpack it:
       scp zenova-<version>.tar.gz user@server:~/
       ssh user@server
       tar -xzf zenova-<version>.tar.gz
       cd zenova-<version>

  2. Check the files are intact:
       sha256sum -c checksums.txt

  3. Run the installer:
       sudo bash install.sh

     It asks for three values from ZENOVA:
       Control Center address   e.g. https://cc.example.com
       Licence key              e.g. ZNV-M-xxxxxxxx-xxxxxxxx
       School code              e.g. TSR-001
     It then writes .env, creates a certificate, starts the services and
     waits until the API answers.

  4. Open the setup page in a browser:
       https://<server-ip>/installer/school
     Follow the three steps: licence check, admin account, school details.
     The certificate is self-signed, so accept the browser warning once.

  5. Sign in at https://<server-ip>/ with the admin account you created.

EVERYDAY COMMANDS
-----------------
  docker compose ps                 status of the five services
  docker compose logs -f backend    live log
  docker compose restart backend    restart one service
  docker compose down               stop everything (data is kept)

  Backups run from the Backup page in the app and land in the `server-data`
  volume (BACKUP_DIR=/data/backups). The database, uploads and the server
  identity are all on volumes, so `docker compose down` never loses them.

UPDATE
------
  tar -xzf zenova-<new-version>.tar.gz && cd zenova-<new-version>
  sudo bash install.sh        # keeps the existing .env
  # point the running stack at the new images:
  docker compose up -d

  The backend runs the database migrations at start. Take a backup first
  (Admin > Backup) - the restore page can roll the database back.

SUPPORT
-------
  support@zenovaerp.com
  Include the support bundle: Admin > System Health > Download support bundle.

(c) 2026 ZENOVA. Proprietary software. No source code is included or licensed.
