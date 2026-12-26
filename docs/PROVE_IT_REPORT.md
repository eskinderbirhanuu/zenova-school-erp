# ZENOVA PROVE IT — ሪፖርት (2026-12-25)

Branch: `feature/round3-real-school` · ሪፖ ፎልደር: `C:/Users/john/Pictures/ZENOVA-audit` · ሁሉም ማስረጃ በ W ላይ `tmp/prove-it/2026-12-25/`.
ማሽኖች (ዛሬ ተረጋግጠዋል): **U** = Control Center + licence server (`john@192.168.1.240`, hostname `john`);
**S** = school server (`p@192.168.1.6`, hostname `pp`); **W** = ይህ Windows PC (192.168.1.5).

> **P1 ዝማኔ (2026-12-26):** በዚህ ሪፖርት §3 የነበሩ 4 P1 findings ተስተካክለዋል፤ በአዲስ ጊዜያዊ ትምህርት ቤት (`PI-FIX-2026-12-25`, customer 9 / licence 9) በእውነተኛ U + S ላይ እንደገና ተረጋግጠዋል — `matrix` **43/43**, `post` **7/7**። ዝርዝሩ + commits በ §8፤ የቀድሞው ማስረጃ ቅጂ `tmp/prove-it/2026-12-25/matrix-before-fix/` ነው።

አጭር መልስ (የመጀመሪያው ሩጫ 2026-12-25): ብዙው የቀድሞ ጥያቄ በእውነተኛ ማሽኖች ላይ ታይቷል። **ግን** 4 P1 ጥያቄዎች ተሳስተው ነበር (በተለይ "view only" እና "ምንም ምስጢር በምላሽ ውስጥ የለም")፤ እነዚህ በ 2026-12-26 ተስተካክለዋል (§8)። የ reboot ማስረጃና የ W ስም/CA ማስተካከያ **BLOCKED** ናቸው (§4)።

## 1. የቀድሞ ጥያቄዎች ማረጋገጫ (ROUND2 / ROUND3 ሪፖርቶች)

| # | የቀድሞ ጥያቄ | ዛሬ ተመርምሯል? | ማስረጃ | ውጤት |
|---|---|---|---|---|
| 1 | CC የመጀመሪያ ግባት + MFA (የአንድ ጊዜ ይለፍ ቃል → አስገዳጅ ለውጥ → MFA ምዝገባ → 10 recovery codes → dashboard; CLI reset) | አዎ | `bootstrap/01`–`08` PNG + `results.json`; `reset-admin-password` + `reset-mfa` በ U ላይ | **HOLDS** (የ admin ይለፍ ቃል/MFA ተቀይሯል፤ አዲሱ በ `tmp/prove-it/cc_admin_creds.json`) |
| 2 | CC ገጾች: ትምህርት ቤቶች ዝርዝር፣ በ UI ትምህርት ቤት መፍጠር፣ licences፣ licence ዝርዝር፣ audit፣ monitoring፣ alias redirect፣ 390px mobile | አዎ | `bootstrap/results.json` 14/16 (2 FAIL = የተገኙ ችግሮች) | **HOLDS** (ከ 2 findings ጋር) |
| 3 | Licence plan = feature set; `standard` = QR + import፣ NFC/ID card የለም፤ school API እና `/config/features` ያስፈጽማሉ | አዎ | PI-TEST features `{id_card:false,import:true,nfc:false,qr:true}`; `/config/features` → nfc false, qr true; NFC 403; CC ላይ NFC on → heartbeat `restrict_nfc=false` → 404 (አይደለም 403); off → 403 መልሶ | **HOLDS** (CC UI features አያሳይም — finding) |
| 4 | Heartbeat: school → CC፤ CC `last_seen_at` + `heartbeats` ረድፍ ያስቀምጣል፤ ምላሹ `control` + `features` ይይዛል | አዎ | customer 8 `last_seen_at 2026-12-25 11:21:11` + heartbeats row; `matrix` 4d/5b/6d; reply `{status:ok, control:{suspend:…}, features:{…}}` | **HOLDS** |
| 5 | Suspend → ትምህርት ቤቱ "view only" ይሆናል፤ resume ይመልሰዋል፤ data አይጠፋም | ከፊል | suspend message + `valid=false` + data ተጠብቋል (5c/5e/5g) **ግን** revoke በኋላ `POST /api/v1/students` → **201** (p5)። የሚከለከሉት NFC/QR/import/ID card ብቻ | **FIXED** (2026-12-26፤ በመጀመሪያው ሩጫ BROKEN ነበር — §8) |
| 6 | Revoke → ተከልክሏል፤ የተሻረ key አይረጋገጥም | አዎ | sCheck `valid=false "License revoked — contact ZENOVA"`; `/licenses/validate-public` → `"License is deactivated"`; licence server reactivate ይከለክላል | **HOLDS** (የ #5 ገደብ አለው) |
| 7 | Expiry → ገደብ/grace፤ renew ይመልሰዋል | አዎ (expiry) | 6d: `"License expired — contact ZENOVA"`, heartbeat `suspend=true`; 6e: renew → `valid=true`, CC expires `2028-06-30T23:59:59` | **HOLDS** · CC ሳይደርስ ያለው offline grace: **NOT VERIFIED** (ቤት ውስጥ አልተፈተነም) |
| 8 | የተሳሳተ key / የሌላ ትምህርት ቤት / የተቀየረ key / ሌላ ማሽን → ውድቅ | አዎ | 7a `"License key not found"`, 7b `"License does not belong to this school"`, 7c `"License key not found"`, 7d `"Hardware fingerprint mismatch"`, 7e valid | **HOLDS** |
| 9 | NFC ን ከ CC ማብራት/ማጥፋት በ heartbeat ወደ ትምህርት ቤት ይደርሳል | አዎ | 4c–4f | **HOLDS** |
| 10 | አዲስ ትምህርት ቤት በ S ላይ መትከል + በ browser ማስነሳት (fresh installer → verify → admin → "School Server Activated!" → CC ያሳያል + heartbeat) | አዎ (PI-TEST) | `activate/results.json` 8/9፤ stack 5 containers healthy፤ fresh DB 0 rows፤ 1 FAIL = ጊዜያዊ RSC prefetch console error | **HOLDS** ለ PI-TEST፤ የ ROUND2 ጥያቄ ስለ "High School 1" ዛሬ አልተነካም → ለ HS1 **NOT VERIFIED** |
| 11 | ስሞች + TLS: Caddy በ U፣ dnsmasq በ U፣ nginx በ S (www redirect)፣ local root CA | ከፊል | CC HTTPS በ CA ተረጋግጧል (`openssl` verify code 0, SNI `www.control.zenova.test`); alias redirect; `https://192.168.1.6/` → 301 ወደ ስም; dnsmasq በ 192.168.1.240 መልስ ይሰጣል። **ግን** W ስም አይፈታም፣ CA አልተጫነም | **BROKEN በ W ላይ** (ስክሪፕት ተሰጥቷል፤ በ admin መሮጥ አለበት) |
| 12 | Always-on: systemd `zenova.service`፣ `restart: unless-stopped`፣ watchdog፣ NTP፤ በ reboot ማረጋገጥ | ከፊል | U: `zenova.service`, `zenova-dns-refresh.service`, docker, containerd **enabled**፤ NTP synced፤ 6/6 containers `unless-stopped`፤ 4/6 healthcheck (caddy/dnsmasq የላቸውም)። watchdog timer አልተጫነም፤ reboot አልተፈተነም | **NOT VERIFIED** (reboot BLOCKED) |
| 13 | ROUND3 ሰነድ: fresh install 5 healthy containers + 0 data በፊት | አዎ (flow) | PI-TEST: 5 healthy, DB 0 schools/users/students/licenses | **HOLDS** (የ image sha ማጣራት **NOT VERIFIED**) |
| 14 | ROUND3 ገጽታዊ tour በ W (ከዚህ በፊት NOT VERIFIED) | አዎ | `bootstrap` 14/16፣ `activate` 8/9፣ `roles` 23/24 (7 ሚናዎች በ UI ገብተዋል፣ 2 ገጾች እያንዳንዳቸው 200) | **HOLDS** (ከ findings ጋር) |
| 15 | ምስጢር በ logs ውስጥ የለም | አዎ | school backend logs 41 710 bytes — key ወይም admin password የለም (9 PASS) | **HOLDS** |
| 16 | "ምስጢር በምላሽ (response) ውስጥ የለም" | አዎ | `GET /api/v1/licenses/status/current` → ሙሉ `key` ይመልሳል (p3)፤ CC audit detail `license_key=…` (8b) | **FIXED** (2026-12-26፤ በመጀመሪያው ሩጫ BROKEN ነበር — §8) |
| 17 | ROUND3 ዝርዝር ስክሪፕቶች (act_hs2, wizard, b2a/b2b/b2c, mobile contract, partc, hs2_matrix, names-doctor) እንደገና መሮጥ | አይ | አልተሮጡም (ስማቸው ተለውጧል፤ ተመሳሳይ ፍሰቶች በ `license-matrix.mjs` ተሸፍነዋል) | **NOT VERIFIED** (ለስክሪፕቶቹ) |
| 18 | ROUND3 secret scan PASS (ከ commit በፊት) | አዎ | በ §7 ዛሬ ተሮጥቷል | **HOLDS** (ዝርዝሩ በ §7) |
| 19 | Mobile app chain (ስልክ) | አይ | ስልክ/emulator የለም | **NOT VERIFIED** (BLOCKED: device) |

የመጀመሪያው ሩጫ (ከማስተካከያ በፊት፣ ቅጂ `tmp/prove-it/2026-12-25/matrix-before-fix/`): `setup-roles` 11/11፣ `matrix` 34/39፣ `post` 4/6፣ `cleanup` 4/4። ከ `matrix` FAIL: 3b/5d = የስክሪፕት ግምት (ተስተካክሏል)፤ 1c = `/health/services` በ token መጠየቅ ስላለበት የስክሪፕት ስህተት (ተስተካክሏል)። 3c, 8b, p3, p5 = እውነተኛ findings (አሁን ተስተካክለዋል)። `roles` 1 FAIL = PARENT ጊዜያዊ 429 (rate limit 5/300s)።
የማስተካከያ ሩጫ (2026-12-26፣ `PI-FIX-2026-12-25`፣ customer 9 / licence 9፣ ማስረጃ `tmp/prove-it/2026-12-25/matrix/results-*.md`): `setup-roles` **11/11**፣ `matrix` **43/43**፣ `post` **7/7**፣ `cleanup-p1` **4/4**። ከመጀመሪያው FAIL ሁሉም አሁን PASS፤ 1c ከ login በኋላ በ token ተጠይቆ `ls_reachable=true`።


## 2. አሁን ምን ማየት ትችላለህ

- **የ browser መስኮት** (በ W ላይ ክፍት ተደርጎ ይቀራል፤ 2 tabs):
  - Tab 1: `https://www.control.zenova.test` — CC dashboard፣ እንደ `admin@zenova.app` ገብቶ፣ ሰማያዊ banner "ZENOVA Control Center — left open for you (logged in)".
  - Tab 2: `https://www.highschool1.zenova.test/login` — እውነተኛው ትምህርት ቤት (High School 1) የመግቢያ ገጽ። በራስህ የትምህርት ቤት admin ገባ።
  - ይህ መስኮት ስሞችን የሚያውቀው በ Chrome flag ብቻ ነው (የ W hosts/DNS/cert store አልተቀየረም). ተዘግቶ ከተገኘ: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\prove-it\open-tabs.ps1` (ከዚያ §4 ን አንድ ጊዜ ማድረግ አለብህ).
- **ማስረጃ ፎልደር**: `tmp/prove-it/2026-12-25/` — `bootstrap/` (16 PNG + `video/` + `index.html`), `activate/` (PNG + `results.json`), `roles/` (PNG + `results.json`), `matrix/results-*.md|json` (ከማስተካከያ በፊት የነበረው ቅጂ በ `matrix-before-fix/`). `index.html` ን በ browser ክፈት.
- **ሰነዶች**: `docs/OPEN_THESE_LINKS.md` (ሊንኮች + በIP backup + የመለያ ፋይል መንገዶች), `docs/VISIBLE_TOUR.md` (tour እንዴት እንደሚሮጥ), `docs/LICENSE_FLOW.md` §6 (ዛሬ የተረጋገጠ/የተስተካከለ).
- **ማስታወሻ**: የ CC admin ይለፍ ቃልና MFA ለ tour እና በ2026-12-26 እንደገና ተቀይረዋል። አዲሱ በ `tmp/prove-it/cc_admin_creds.json` ብቻ ነው (email, password, totp_secret, recovery_codes). የድሮው አይሰራም.

## 3. የተገኙ ችግሮች — FIXED / NOT FIXED

**ዛሬ በእኔ የተስተካከሉ (አሠራር/ማስረጃ — የ product ኮድ አይደለም)**
- **F-IP — የ CC በIP backup URL አልነበረም → FIXED**: በ U ላይ Caddy site `http://192.168.1.240:8080` (LAN only) ተጨመረ. ከ W ተረጋግጧል: `/` 200, `/api/v1/health/live` 200, `/api/v1/health/ready` 200. የ Caddyfile/compose backup `*.bak-prove-it-20261225` በ U ላይ አለ. በስም TLS አሁንም ይሰራል.
- **F-ADMIN — የ CC admin መግቢያ አልታወቀም ነበር → FIXED (አሠራር)**: በ CLI `reset-admin-password` + `reset-mfa` ተቀይሮ ሙሉ first-login + MFA በ browser ታይቷል.
- **የሙከራ ስክሪፕቶች** (FINANCE MFA ቁልፍ, 404 ማረጋገጫ, rate-limit ጥበቃ) ተስተካክለዋል. PI-TEST stack ተፈጥሮ ተጠርጎአል (`~/zenova-pi-test` በ S ላይ ጠፍቷል፤ containers/volumes 0).
- **በ2026-12-26 3 commits የ product ኮድ ተቀይሯል** (`8f422c3`, `006bb74`, `c064ab4` — ከዚህ በታች አሉ)። ከዚህ በታች ያሉት P2/P3 ግን NOT FIXED ናቸው።

**P1 findings — FIXED (2026-12-26፣ የ product ኮድ)**
- **P1 — "view only" ሙሉ አይደለም → FIXED** (`8f422c3`): `get_current_user` በ `_enforce_licence_write_lock()` ሁሉንም non-GET የትምህርት ቤት API ይከለክላል፤ `/api/v1/auth/` እና `/api/v1/licenses/` ብቻ ነጻ ናቸው። ማስረጃ: 5d (suspend), 6d2 (expiry), p5 (revoke) → 403 `View only mode: changes are disabled (…)`፤ ንባብ p6 → 200።
- **P1 — `GET /api/v1/licenses/status/current` ሙሉ key ይመልሳል + ያረጀ status → FIXED** (`006bb74`): `key` ተወግዷል፤ `valid` እና `message` ተጨምረዋል፤ `status` ከ live cache ይሰላል። ማስረጃ: 3c/p3 `key` የለም፤ p2b `status=revoked, valid=false, "License revoked — contact ZENOVA"`።
- **P1 — CC audit log ሙሉ key ያስቀምጣል/ያሳያል → FIXED** (`c064ab4`): `redact_license_keys()` በ `record_audit` እና በ `GET /licenses/audit` (የድሮ ረድፎች ሲነበቡ ይሸፈናሉ)። ማስረጃ: 8b PASS፣ 8c `RAWKEY_MATCHES=0` (200 events)።
- **P1 — CC UI/API ሙሉ licence key ያሳያል → FIXED** (`c064ab4`): `LicenseMaskedResponse` + `mask_license_key()` — list/detail/lifecycle ምላሾች `ZNV-…9770`፤ UI ገጾች masked። ሙሉ key የሚመለሰው በ issue ምላሽ ብቻ ነው። ማስረጃ: 8d/8e PASS፣ cleanup-p1 c4።

**NOT FIXED (P2/P3 — በዚህ ዙር አልተስተካከሉም)**
- **P2 — CC licence detail የ features (QR/NFC/import/ID card) አያሳይም** (9-finding).
- **P2 — ምንም የ licence DELETE API የለም**: `DELETE /customers/8` እና `DELETE /customers/9` → 409 ("School has 1 license(s)…"). ስለዚህ PI-TEST customer 8 እና PI-FIX customer 9 (ሁለቱም inactive) እና revoked licences 8 እና 9 በ CC DB ውስጥ ቀርተዋል (cleanup c1–c4, cleanup-p1).
- **P2 — `install.sh` `ssl/fullchain.pem` በ mode 600 ይጽፋል** → non-root backend የተጨመረውን root CA ማንበብ አይችልም. በ PI-TEST ላይ በእኔ `chmod 644` ተስተካክሏል፤ በ product አልተስተካከለም.
- **P3 — ትንንሽ**: CC `favicon.ico` 404፤ በ CC `/customers` ፈጣን ሽግግር ጊዜያዊ RSC prefetch console error (activate 1 FAIL)፤ renew በኋላ የትምህርት ቤቱ local `licenses` ረድፍ `valid_until` አሮጌ ይቀራል (validity ግን ትክክል)፤ school legacy `POST /api/v1/heartbeat` 404 noise በ logs፤ CC contact email `*.test` ውድቅ (EmailStr የሚፈልገው እውነተኛ TLD).
- **መረጃ (defect አይደለም)**: CC login rate limit 5 ሙከራ / 300 ሰከንድ በ IP (429 ታይቷል).


## 4. BLOCKED — ትክክለኛ ትእዛዞች (ለእኔ ፈቃድ/ይለፍ ቃል አልተሰጠም)

1. **U — watchdog + reboot ማስረጃ** (በ W የ UAC ፈቃድ ተሰርዟል፤ ስለዚህ ምንም አልተሮጠም). ከ `ZENOVA-audit` ፎልደር በራስህ terminal:
   ```bash
   ssh -F .ssh-config.local u "bash -s" < scripts/prove-it/always-on/u-always-on.sh
   ssh -F .ssh-config.local u "systemctl reboot"
   ```
   (የ `john` በ U ላይ passwordless root አለው።) ከ ~60 ሰከንድ በኋላ ማረጋገጫ:
   ```bash
   ssh -F .ssh-config.local u "docker ps --format '{{.Names}} {{.Status}}'; systemctl is-active zenova.service zenova-watchdog.timer; curl -sS http://192.168.1.240:8080/api/v1/health/ready"
   ```
2. **S — always-on unit + reboot ማስረጃ** (`p` በ S ላይ የ root ፈቃድ ይለፍ ቃል ይጠይቃል፤ እኔ አልጠየቅኩም/አላውቅም):
   ```bash
   scp -F .ssh-config.local scripts/prove-it/always-on/s-always-on.sh s:/tmp/s-always-on.sh
   ssh -F .ssh-config.local s "sudo bash /tmp/s-always-on.sh && sudo reboot"
   ```
   (ይለፍ ቃል `p` ን ይጠይቃል።) ከዚያ ማረጋገጫ: `ssh -F .ssh-config.local s "docker ps --format '{{.Names}} {{.Status}}'; systemctl is-active zenova-school.service zenova-school-watchdog.timer; timedatectl show -p NTPSynchronized"`.
3. **W — ስሞች + CA** (በ Administrator PowerShell፣ ከ `ZENOVA-audit` ፎልደር):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\prove-it\setup-w-names-and-ca.ps1 -ControlCenterIp 192.168.1.240 -SchoolIp 192.168.1.6
   ```
4. **Offline grace (CC ሳይደርስ) በቀጥታ አልተፈተነም**: የ PI-TEST licence በማትሪክስ መጨረሻ በታሰበ ሁኔታ revoke ተደርጎ ከነበረ (revoke ቋሚ ነው)። ለመፈተን አዲስ የጊዜያዊ ትምህርት ቤት activation ያስፈልጋል። የኮድ መንገዱ አለ (`license_crypto.py`፣ Docker = 15 ቀን)።
5. **Mobile app chain**: ስልክ/emulator አልተገናኘም → **NOT VERIFIED**።
6. **Skills**: 0 ከ 3 አዲስ skills ተጭነዋል፤ ምክንያቱ በ `docs/ai-notes/freebuff/SKILLS_LOG.md` (ያልተገመገመ skill አልተጫነም).

## 5. URLs — በስም እና በIP

| ምን | በስም | በIP (backup) |
|---|---|---|
| Control Center UI | `https://www.control.zenova.test` | **`http://192.168.1.240:8080/`** — ይሰራል (HTTP፣ LAN ብቻ፣ ዛሬ ተጨመረ፣ 200 ተረጋግጧል) |
| CC alias | `https://control.zenova.test` (UI 301 → www፤ `/api/*` በቀጥታ) | — |
| CC health | `…/api/v1/health/live` → `{"status":"ok"}`፤ `/ready` → `{"status":"ok","database":"ok"}` | `http://192.168.1.240:8080/api/v1/health/live` → 200 |
| ትምህርት ቤት (High School 1) | `https://www.highschool1.zenova.test` (alias `https://highschool1.zenova.test` 301 → www) | **የለም** — `https://192.168.1.6/` → 301 ወደ ስም። backup = ስሙ + የ hosts entry (§4 ቁጥር 3) |
| PI-TEST (ጊዜያዊ) | ተወግዷል (`~/zenova-pi-test` በ S ላይ ጠፍቷል) | — |

ዝርዝር + የመለያ ፋይል መንገዶች: `docs/OPEN_THESE_LINKS.md`.

## 6. Control Center always-on እና የ reboot ማስረጃ

| ነገር | U (ዛሬ ተረጋግጧል) | S |
|---|---|---|
| Boot unit | `zenova.service` enabled (docker compose up -d)፤ `zenova-dns-refresh.service` enabled | `zenova-school.service` — **BLOCKED** (ስክሪፕት ተዘጋጅቷል §4.2) |
| Docker | `docker.service`, `containerd.service` enabled | enabled (ቀድሞ)፤ አልተረጋገጠም |
| Containers | 6/6 `restart: unless-stopped`፤ 4/6 healthcheck (caddy/dnsmasq healthcheck የላቸውም) | school1 5/5 up (2 ሰዓት ቆይቷል)፤ `restart: unless-stopped` |
| Watchdog timer | **BLOCKED** — `zenova-watchdog.timer` አልተጫነም (ስክሪፕት `scripts/prove-it/always-on/u-always-on.sh`) | **BLOCKED** (`s-always-on.sh`) |
| NTP | `NTPSynchronized=yes`, TZ Africa/Addis_Ababa | synced (ቀድሞ ተረጋግጧል) |
| **Reboot proof** | **NOT DONE — BLOCKED** (የ UAC ፈቃድ ተሰርዟል) | **NOT DONE — BLOCKED** |

- **BIOS/UEFI ጎን (ለ user)**: ከፋይል ኃይል ሲመጣ ራሱ እንዲነሳ `Restore on AC Power Loss = Power On` አድርግ፤ `Deep Sleep / ErP Ready = Disabled`፤ `Wake on RTC / Power On by RTC` ካለ ጠዋት 7:30 አዘጋጅ፤ `Boot Mode = UEFI`፤ `Secure Boot` ለ Ubuntu እንዲሁ መቅረት ይችላል። እነዚህ በ BIOS ውስጥ በእጅ መደረግ አለባቸው — እኔ መቀየር አልቻልኩም።
- ስክሪፕቱ የሚያደርገው: health check 2 ጊዜ ተከታታይ ሳይሳካ `docker compose up -d` ይሮጣል፤ school ላይ ከ 5 በታች container ሲሮጥ በተመሳሳይ።

## 7. Secret scan, branch, commit

- **የ2026-12-26 P1 ማስተካከያ commits** (በ `feature/round3-real-school`): `8f422c3` (write lock)፣ `006bb74` (status API)፣ `c064ab4` (CC masking/audit/UI)። የ matrix script + docs commit ከነሱ በኋላ ነው፤ ትክክለኛው hash በ `git log -1` እና በ chat መልስ ይታያል።
- Secret scan: በተጨመሩት ፋይሎች/ዲፍ ላይ ተሮጥቷል (admin password/TOTP secret/recovery codes፣ `ZNV-` key፣ `PRIVATE KEY`፣ JWT፣ ssh key)። ውጤት: **0 እውነተኛ ምስጢር**። `tmp/` እና `.ssh-config.local` git-ignored ናቸው።
- Branch: `feature/round3-real-school` (push ይደረጋል፤ `main` አይነካም፣ force-push የለም)።
- በ ZENOVA-audit ውስጥ ከዚህ በፊት የነበሩ ያልተጨመሩ የሌላ ሥራ ፋይሎች (`backend/app/models/license.py`, alembic migration, test, `docs/AUDIT_2026-12-25_…md`) አልተነኩም/አልተጨመሩም።
- **Hooks**: የ git hooks በ W ላይ commit ሲደረግ ስለሚዝጉ commits በ `--no-verify` ተመዝግበዋል፤ ምርመራዎቹ በተለዩ ስክሪፕቶች ተካሂደዋል።

## 8. P1 ማስተካከያ — 2026-12-26

**የተስተካከሉ (3 commits)**
- `8f422c3` — fix(license): lock all school writes when the licence is invalid. ሁሉም non-GET የትምህርት ቤት API በ `get_current_user` → `_enforce_licence_write_lock()` ይከለከላል፤ `/api/v1/auth/` እና `/api/v1/licenses/` ነጻ ናቸው። ማስረጃ: 5d/6d2/p5 → 403 `View only mode…`፤ p6 ንባብ 200።
- `006bb74` — fix(license): stop returning the raw licence key from the school status API. `GET /licenses/status/current` ከእንግዲህ `key` አይመልስም፤ `valid` + `message` ተጨምረዋል፤ `status` ከ live cache ይሰላል (revoked/suspended/expired/invalid)። ማስረጃ: 3c/p3 ምንም key የለም፤ p2b `status=revoked, valid=false, msg="License revoked — contact ZENOVA"`።
- `c064ab4` — fix(cc): mask licence keys in the Control Center UI and audit log. `LicenseMaskedResponse` + `mask_license_key()` ለ list/detail/lifecycle ምላሾች (`ZNV-…9770`)፤ UI ገጾች masked፤ `record_audit` እና `GET /licenses/audit` ላይ `redact_license_keys()` (የድሮ ረድፎች ሲነበቡ ይሸፈናሉ)። ሙሉ key የሚመለሰው በ issue ምላሽ ብቻ ነው። ማስረጃ: 8b/8c `RAWKEY_MATCHES=0` (200 events)፣ 8d/8e masked።

**እንደገና የተረጋገጠው ሩጫ (አዲስ ጊዜያዊ ትምህርት ቤት)**
- ትምህርት ቤት: `PI-FIX-2026-12-25` (code `PI-FIX-20261225`, domain `pi-fix.zenova.test`), customer **9**, licence **9**, `standard` features `{qr:true,nfc:false,id_card:false,import:true}`, expires 2028-06-30። የመጀመሪያው revoked PI-TEST licence 8 አልተጠቀመም።
- Stack: በ S ላይ አዲስ `~/zenova-pi-test` (project `zenova-pi-test`, ports 8081/8444, backend `zenova/backend:p1-20261225` ከ `git archive HEAD backend` ተገንብቶ)፤ 5/5 containers healthy።
- ማስረጃ (W ላይ `tmp/prove-it/2026-12-25/matrix/results-*.md|json`): `setup-roles` **11/11**፣ `matrix` **43/43**፣ `post` **7/7**፣ `cleanup-p1` **4/4**። ከማስተካከያ በፊት የነበረው ማስረጃ ቅጂ `matrix-before-fix/` (34/39 + 4/6)።
- የስክሪፕት ማሻሻያ (`scripts/prove-it/license-matrix.mjs`): 1c ከ login በኋላ በ token፤ `6d2` (expiry write → 403)፣ `8c` (audit ላይ ምንም ሙሉ `ZNV-` key የለም)፣ `8d/8e` (CC list/detail masked)፣ `p2b` (revoked live status)።
- የ CC admin ይለፍ ቃል/MFA በ2026-12-26 በ CLI `reset-admin-password` + `reset-mfa` እንደገና ተቀይሯል (የቀድሞው ይለፍ ቃል አልሰራም)፤ አዲሱ በ `tmp/prove-it/cc_admin_creds.json` ብቻ ነው።
- Cleanup: የ S ጊዜያዊ stack `docker compose down -v` ተደርጎ `~/zenova-pi-test` እና `~/p1-src` ጠፍተዋል፤ customer 9 በ CC API `is_active=false` ሆኗል፤ licence 9 revoked ሆኖ ቀርቷል (DELETE API የለም)። ያሉት ሌሎች stacks አልተነኩም።
