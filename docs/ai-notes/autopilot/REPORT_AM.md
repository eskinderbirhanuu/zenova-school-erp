# ሪፖርት (Amharic, simple words) — 2026-12-26

## 1. ከ GitHub ያገኘሁት

- `arena/849b259d-zenova-school-erp` — 2026-12-25 ካየነው በኋላ ብዙ አዲስ ነገር ተጨምሯል፦
  - **Security audit A-01 … A-25** (Chapa webhook ማረጋገጫ፣ heartbeat signature ጊዜ+nonce+body እንዲሸፍን፣ recovery token፣ JWT፣ rate limit፣ docs gating፣ dependency CVE…)
  - **Design files S1–S13** (login፣ app shell፣ dashboards፣ card print፣ payroll/registrar፣ operations፣ Control Center…)
  - **UI port ደረጃ 1** (tokens፣ shared components፣ Amharic font በአካባቢ፣ 404/500/offline ገጾች፣ `/offline` ያለ login)
- `feature/round3-real-school` — `7ccbcd4` (prove-it ማስረጃ)
- `feature/ui-integration-2026-12-26` — ትናንት ያደረግኩት merge (`632157b`) እዚህ ላይ ገብቷል፤ ሌላ agent ቀጥሎበታል።

**ውሳኔ (REVIEW):**
| ቡድን | ውሳኔ | ምክንያት |
|---|---|---|
| UI/UX + theme engine + card print + fleet | KEEP | የተጠየቀው UI ስራ |
| Student import (savepoint + dry-run) | KEEP (ከእኛ user_id guard ጋር) | ጠንካራ፣ tests አሉት |
| Backup JSON + verify/restore | KEEP (ከእኛ encryption/status ጋር) | ሁለቱም ተዋሕደዋል |
| Security audit A-01…A-25 | PENDING | trial merge 35 conflicts — ጊዜ ይፈልጋል |
| Design files (S1–S13 .html) | KEEP እንደ ማጣቀሻ | ኮድ አይጎዳሉ |

## 2. ዛሬ የተሰራ

1. **Merge ተጠናቋል** (ትላንት) — `632157b`፤ school tests 1223 passed (2 ብቻ የሚወድቁት ከ merge በፊትም ይወድቁ ነበር)።
2. **Login መመለስ** (ሁለቱም ማሽኖች) — ያለ ምንም web backdoor፣ በ SSH CLI ብቻ፦
   - **Control Center (U)**፦ `admin@zenova.app` — password ተቀይሯል፣ MFA ተሰርዟል (አዲስ authenticator ትጨምራለህ)።
     ፋይል፦ `/home/john/zenova-deploy/OWNER_HANDOVER.txt` (mode 600)
     ለማንበብ፦ `ssh u "cat /home/john/zenova-deploy/OWNER_HANDOVER.txt"`
     URL፦ `http://192.168.1.240:8080`
   - **School ERP (S)**፦ `admin@hs1.zenova.app` — password ተቀይሯል፣ MFA ተሰርዟል።
     ፋይል፦ `/home/p/OWNER_HANDOVER.txt` (mode 600)
     ለማንበብ፦ `ssh s "cat /home/p/OWNER_HANDOVER.txt"`
     URL፦ `https://192.168.1.6`
   - ሁለቱም በ curl ተፈትነዋል → **200 OK**። የመጀመሪያ ግባት ላይ password እንዲቀየር ተገድዷል።
   - አዲስ CLI ተጨምሯል፦ `backend/scripts/reset_admin_password.py` (ወደ ፊት ለመድገም)።
3. **Watchdog** በ U ተጭኗል (በየ 2 ደቂቃ health ይመለከታል፤ 3 ጊዜ ከተከሸፈ compose ያስነሳል)። Template በ `deploy/systemd/`።
4. **License / heartbeat** ተረጋግጧል፦ school ↔ CC heartbeat 200፣ licence `valid` (validate-public)።
5. **Branch ተጭኗል**፦ `integration/2026-12-26` (tip `e542c15`)።

## 3. BLOCKED (እኔ ማድረግ የማልችለው — አንተ ማድረግ ያለብህ)

1. **S (school) sudo password** — watchdog እና የ boot unit ለመጻፍ። ትእዛዞቹ፦
   ```bash
   ssh s
   sudo cp /home/p/zenova-1.1.0/../../tmp/zenova-watchdog.sh /usr/local/bin/   # ወይም ከ repo deploy/systemd/ ገልብጥ
   sudo tee /etc/systemd/system/zenova-watchdog.service   # (ማሽኑ ላይ ካለው repo ስክሪፕት)
   sudo systemctl daemon-reload && sudo systemctl enable --now zenova-watchdog.timer
   sudo systemctl disable --now zenova-org.service   # የቆመ አገልግሎት (deploy-org የለም)
   ```
2. **Domain ለ public name** — `deploy/names.env` ውስጥ `PUBLIC_DOMAIN=` ባዶ ነው። ጎራ ከገዛኸው በኋላ Cloudflare Tunnel + DNS API token ያስፈልጋል። (ሳይገዛ ድረስ ምንም ወደ ኢንተርኔት አልተከፈተም።)
3. **Arena security audit (A-01…A-25) ማዋሃድ** — 35 conflict አለው፤ ብቻውን ስራ ነው። ለሚቀጥለው agent ፕሮምፕ፦
   > "In the worktree, branch `integration/2026-12-26`, run `git merge origin/arena/849b259d-zenova-school-erp --no-commit`. Resolve the 35 conflicts keeping BOTH: arena's A-01..A-25 security fixes and our licence/heartbeat-authority work. Run backend tests + control-center tests. Push only your branch."

## 4. ማወቅ ያለብህ

- የ school stack ስሪት አሁን `1.1.1` ነው (`/home/p/zenova-1.1.0/.env` → `ZENOVA_VERSION`), DB backup `/home/p/pre_deploy_1111.sql`።
- መመለስ ከፈለግክ፦ `ZENOVA_VERSION=1.1.0` ቀይር → `docker compose -f docker-compose.yml -f docker-compose.names.yml up -d backend frontend`።
- ሁለቱም ማሽኖች ከ power በኋላ በራሳቸው ይነሳሉ (docker enabled + restart: unless-stopped)።
