# CUSTOMER INSTALL GUIDE — ZENOVA School ERP
# የደንበኛ መጫኛ መመሪያ — ዜኖቫ የትምህርት ቤት ሥርዓት

This guide installs ZENOVA from the customer package. It needs no source code
and no repository access. One person can do it in about ten minutes.

ይህ መመሪያ ዜኖቫን ከደንበኛ ጥቅል ይጭናል። ምንም ኮድ ወይም መጋዘን (repository) አያስፈልግም።
አንድ ሰው በአስር ደቂቃ ውስጥ ማጠናቀቅ ይችላል።

---

## 1. What you need / የሚያስፈልግዎ

| Item | Detail |
|---|---|
| Server | Ubuntu 22.04 or 24.04, 64-bit, 4 GB RAM, 20 GB free disk |
| Software | Docker Engine 24+ with the Compose plugin |
| From ZENOVA | Package file, Control Center address, licence key, school code |

| ንጥል | ዝርዝር |
|---|---|
| ሰርቨር | ኡቡንቱ 22.04 ወይም 24.04፣ 64-bit፣ 4GB RAM፣ 20GB ነፃ ዲስክ |
| ሶፍትዌር | Docker Engine 24+ እና Compose plugin |
| ከዜኖቫ | የጥቅል ፋይል፣ የቁጥጥር ማዕከል (Control Center) አድራሻ፣ የፈቃድ ቁልፍ፣ የትምህርት ቤት ኮድ |

---

## 2. Steps / ደረጃዎች

### Step 1 — Install Docker / ደረጃ 1 — ዶከርን ይጫኑ

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"   # log out and in again
```

Check / ያረጋግጡ:

```bash
docker --version && docker compose version
```

### Step 2 — Copy and unpack the package / ደረጃ 2 — ጥቅሉን ይቅዱና ይክፈቱ

```bash
scp zenova-1.0.0.tar.gz you@server:~/
ssh you@server
tar -xzf zenova-1.0.0.tar.gz
cd zenova-1.0.0
sha256sum -c checksums.txt      # every file must say "OK"
```

If a checksum fails, stop and ask ZENOVA for a new package.
Checksum ካልተሳካ፣ ይዘጋጁና አዲስ ጥቅል ይጠይቁ።

### Step 3 — Run the installer / ደረጃ 3 — ጫኚውን ያሂዱ

```bash
sudo bash install.sh
```

It asks three values / ሦስት እሴቶችን ይጠይቃል:

| Question | Example | Where it comes from |
|---|---|---|
| Control Center address | `https://cc.zenova.et` | from ZENOVA |
| Licence key | `ZNV-M-xxxxxxxxxxxxxxxx-ABCD` | Control Center → Schools → New School |
| School code | `TSR-001` | the same school record |

Then it does the rest by itself / ከዚያ ቀሪውን ራሱ ይሠራል:

1. loads the two images,
2. writes `.env` with new random secrets (mode 600),
3. creates a self-signed certificate,
4. starts the five services and runs the database migrations,
5. waits until the API answers, then prints the address.

`install.sh` writes every secret itself, including `SYNC_SECRET` (it signs the
heartbeat between this school and the Control Center). Nobody has to type a
password, and no default account exists: the first user is created in step 4.

Measured test run, 2026-12-13: the stack answered 113 seconds after the command
started, with a fresh database (122 tables) and **0 users** — no demo data. That
run reused images that were already loaded, so add the time to load the two
image archives (about 660 MB) on a real server.

---

## 8. Updating ZENOVA / ዜኖቫን ማዘመን

ZENOVA never upgrades itself. An operator does it by hand, in this order:

1. **Check.** On the school server, open Settings → System → “Check for
   updates”, or run `curl -s http://localhost:8088/api/v1/health/update-status`
   (authenticated). The Control Center replies with the new version, changelog,
   package size and SHA-256.
2. **Download** the package from the Control Center (Updates page → Download),
   or receive it from ZENOVA.
3. **Verify the file.** `sha256sum zenova-<version>.tar.gz` must equal the
   checksum shown by the Control Center. Stop if it does not.
4. **Back up the database.** `bash scripts/backup-now.sh` (or the Backup page).
   Confirm the dump exists in `/data/backups`.
5. **Unpack and load the images.** `tar -xzf zenova-<version>.tar.gz`, then
   `gunzip -c zenova-backend-<version>.tar.gz | docker load` and the same for
   frontend.
6. **Run migrations.** `docker compose --env-file .env up -d` then
   `docker compose exec backend alembic upgrade head`. If it fails, run
   `alembic downgrade -1` and stop.
7. **Health check.** `curl -s https://localhost/api/v1/health/live` and
   `/api/v1/health/ready` must both return 200; log in as an admin and open
   the dashboard.
8. **Roll back on failure.** Restore the database from step 4, re-load the
   previous images, and restart.

Never run two versions at once, and never skip the backup.

የዜኖቫ ራሱ አይዘመንም። ኦፕሬተር በእጅ ያዘምናል፣ በዚህ ቅደም ተከተል:

1. **ማረጋገጥ** — በትምህርት ቤት ሰርቨር Settings → System → “Check for updates”
   (ወይም `curl` ከላይ)።
2. **ማውረድ** — ከቁጥጥር ማዕከል (Updates → Download) ወይም ከዜኖቫ።
3. **ፋይሉን ማረጋገጥ** — `sha256sum` ከቁጥጥር ማዕከል ከተሰጠው checksum ጋር መመሳሰል
   አለበት።
4. **የውሂብ ቋት ምትኬ** — `scripts/backup-now.sh` (ወይም Backup ገጽ)። ፋይሉ
   `/data/backups` ውስጥ መኖሩን ያረጋግጡ።
5. **ምስሎችን መጫን** — `tar -xzf ...` ከዚያ `docker load`።
6. **Migration ማሄድ** — `docker compose ... up -d` ከዚያ `alembic upgrade head`።
   ካልተሳካ `alembic downgrade -1` እና ይቆሙ።
7. **ጤና ምርመራ** — `/health/live` እና `/health/ready` ሁለቱም 200 መመለስ
   አለባቸው።
8. **በ_AA (failure) ወደ ኋላ መመለስ** — ከደረጃ 4 የውሂብ ቋት ምትኬን መመለስ፣
   የቀድሞውን ምስል መጫን፣ እንደገና ማስጀመር።

### Step 4 — Complete the setup in the browser / ደረጃ 4 — በአሳሽ ማጠናቀቅ

Open:

```
https://<server-ip>/installer/school
```

The certificate is self-signed. Accept the warning once.
ሰርተፊኬቱ በራሱ የተፈረመ ነው። ማስጠንቀቂያውን አንድ ጊዜ ይቀበሉ።

1. The licence check passes (the installer shows the school name and expiry).
2. Create the school administrator (email, strong password).
3. Confirm the school name and code, then finish.
4. Sign in at `https://<server-ip>/`.

### Step 5 — Check the system / ደረጃ 5 — ሥርዓቱን ያረጋግጡ

```bash
docker compose ps                 # five services, "healthy"
docker compose logs --tail=50 backend
```

In the app: **Admin → System Health** must show the licence valid, a backup
made, and the disk below 80%.

በመተግበሪያው ውስጥ፡ **Admin → System Health** ፈቃዱ ትክክል፣ ምትኬ (backup) ተደርጓል፣
ዲስኩ ከ80% በታች መሆኑን ያሳያል።

---

## 3. Which server is authoritative / የትኛው ሰርቨር ስልጣን አለው

The **Control Center is the one licence authority** a school talks to.

- `control-center/` — the operator product. It creates schools, issues licence
  keys, records renewals and suspensions, and serves
  `POST /api/v1/licenses/validate-public`, which the school calls.
- `license-server/` — an **internal service of the Control Center**. It signs
  the keys and keeps the licence database. It is never given to a customer and
  a school must not point at it.

The package therefore sets one address only:

```
ZENOVA_LICENSE_SERVER=https://<control-center>
```

**የቁጥጥር ማዕከል (Control Center) ብቸኛው የፈቃድ ስልጣን ነው።** ትምህርት ቤቱ ሊነጋገረው
የሚገባው የቁጥጥር ማዕከልን ብቻ ነው። `license-server/` የቁጥጥር ማዕከል ውስጣዊ አገልግሎት
ነው፤ ለደንበኛ አይሰጥም።

---

## 4. Backups / ምትኬ

- Backups live on the `server-data` volume (`/data/backups`), encrypted with
  `age` by default.
- **Admin → Backup** makes one now; the scheduler makes one every day.
- **Admin → Backup → Restore** rolls the database back to a chosen file.
- ምትኬዎች በ `server-data` ቮልዩም ውስጥ ይቀመጣሉ። **Admin → Backup** አሁን ያደርጋል፤
  መርሐግብሩ በየቀኑ ያደርጋል። **Restore** የተመረጠውን ፋይል መልሶ ያስገባል።

## 5. Update / ማሻሻያ

```bash
tar -xzf zenova-1.1.0.tar.gz && cd zenova-1.1.0
sudo bash install.sh          # keeps the existing .env
docker compose up -d
```

The backend runs the migrations at start. Take a backup first.
ባክኤንዱ ሲጀመር ማሻሻያዎቹን (migrations) ያሂዳል። አስቀድመው ምትኬ ያድርጉ።

## 6. If something goes wrong / ችግር ካጋጠመ

| Symptom | Check |
|---|---|
| Page does not open | `docker compose ps`, then `docker compose logs nginx` |
| "Invalid or missing CSRF token" | open the site over `https://`, not `http://` |
| Login says "View only mode" | licence expired or the server clock is wrong: Admin → System Health |
| Setup page says "Server already registered" | the school is installed; use `/login` |
| API 502 | `docker compose logs backend`; wait 60 s after a restart |

| ምልክት | ማረጋገጫ |
|---|---|
| ገጹ አይከፈትም | `docker compose ps` እና `docker compose logs nginx` |
| "Invalid or missing CSRF token" | በ `https://` ይክፈቱ |
| "View only mode" | ፈቃድ አልቋል ወይም የሰርቨሩ ሰዓት ትክክል አይደለም |
| "Server already registered" | ሥርዓቱ ተጭኗል፤ `/login` ይጠቀሙ |

Support / ድጋፍ: `support@zenovaerp.com` — attach the support bundle
(Admin → System Health → Download support bundle).

## Second school on the same server

By default the installer uses the Compose project name `zenova`. To run a second,
separate school on the same Docker host, give it its own project name, ports and
data folder, for example:

```bash
COMPOSE_PROJECT_NAME=zenova2 HTTP_PORT=8081 HTTPS_PORT=8444 bash install.sh
```

The two schools then have separate containers, databases and volumes. Each school
still needs its own licence key; a key from one school is rejected by the other.
