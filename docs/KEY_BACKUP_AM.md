# የላይሰንስ ቁልፍ የመጠባበቂያ አሰራር (KEY_BACKUP_AM)

ይህ ሰነድ በ U (Control Center + licence server) ላይ ያለውን የላይሰንስ መፈረሚያ የግል ቁልፍ (signing private key) እንዴት በደህና ማስቀመጥ እንደሚቻል ያስረዳል። ቁልፉን በጭራሽ አላነበብኩም፣ አልቀዳሁም፣ አላተምኩም።

## 1. ቁልፉ የሚገኝበት ቦታ
- ቁልፉ የሚገኘው በ U ላይ ብቻ ነው። ትክክለኛውን ፋይል ለማየት (ይዘቱን ሳያሳዩ):
  ```bash
  ssh u
  ls -la /home/john/zenova-deploy/ | grep -iE 'licen|key|pem'
  # ወይም በ container ውስጥ ያለውን ስም ብቻ ለማየት:
  docker inspect zenova-u-license --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
  ```
- የፋይሉ ፈቃድ መጠን `0600` እና ባለቤቱ root ወይም የሰርቪሱ ባለቤት መሆን አለበት። ለመፈተሽ፦
  ```bash
  sudo stat -c '%a %U %n' <key-path>
  ```
  `600` ካልሆነ፦ `sudo chmod 600 <key-path>` እና `sudo chown root:root <key-path>`።

## 2. የተመሰጠረ (encrypted) ኦፍላይን መጠባበቂያ ማዘጋጀት
ይህን ስራ ባለቤቱ ራሱ ያደርጋል። የይለፍ ማለፊያውን (passphrase) በራሱ ይጽፋል፤ እኔ አላየውም።

1. የሚሰራ ኮምፒውተር ላይ (በ U ላይ ብቻ ሳይሆን) ትእዛዙን ያስፈጽሙ፦
   ```bash
   gpg --symmetric --cipher-algo AES256 --output zenova-license-key-2026-12-27.gpg <key-path>
   ```
   ወይም በ `age`፦
   ```bash
   age -p --output zenova-license-key-2026-12-27.age <key-path>
   ```
   `gpg` የይለፍ ማለፊያውን ሁለት ጊዜ ይጠይቃል። ጠንካራ (ቢያንስ 20 ፊደል) ይምረጡ።
2. የተፈጠረውን ፋይል ሁለት የተለያዩ USB ዘንጎች (USB sticks) ላይ ያስቀምጡ። ሁለቱም በተለያዩ ደህና ቦታዎች ይቀመጡ።
3. የመፍታት ሙከራ ያድርጉ (በአንድ USB ላይ ብቻ)፦
   ```bash
   gpg --decrypt zenova-license-key-2026-12-27.gpg | cmp - <key-path> && echo "BACKUP OK"
   ```
   ወይም `age --decrypt zenova-license-key-2026-12-27.age | cmp - <key-path> && echo "BACKUP OK"`
   `BACKUP OK` ካላለ ወዲያው ይድገሙት።
4. የይለፍ ማለፊያውን በወረቀት ወይም በይለፍ ቃል አስተዳዳሪ (password manager) ላይ ያስቀምጡ። በ chat፣ በ git ወይም በኢሜይል አይላኩ።
5. የተመሰጠረውን ፋይል ብቻ ያስቀምጡ፤ ግልጽ ቅጂውን ከ USB ላይ አይተዉ።

## 3. ቁልፉ ሲጠፋ ወይም ሲበላሽ
- አዲስ ቁልፍ ተፈጥሮ መፈረም ይቀየራል፤ ሁሉም ትምህርት ቤቶች አዲሱን የህዝብ ቁልፍ (public key) ማግኘት አለባቸው። ስለዚህ ይህን መጠባበቂያ ከመፈጠሩ በፊት ማድረግ አለበት።
- በ container ውስጥ ያለውን ቁልፍ በ `docker cp` አያንቀሳቅሱ፤ ለውጥ ካስፈለገ በ compose volume በኩል ያድርጉ።

## 4. የሌላው ምስጠራ እና የዕለታዊ መጠባበቂያ
- የላይሰንስ ቁልፍ ብቻ ሳይሆን የውሂብ ጎታ መጠባበቂያዎችም ይመሰጠሩ፤ በ S ላይ `BACKUP_ENCRYPTION_KEY` አልተቀመጠም፤ ስለዚህ ዛሬ የመጠባበቂያ ፋይሎች ግልጽ ናቸው። ይህን በ `.env` ውስጥ በማስቀመጥ ያስተካክሉ (ዋጋውን አትጻፉ)።
- የምስጠራ ቁልፉን እና የይለፍ ማለፊያዎችን ሁሉ በተለያዩ ሁለት ቦታዎች ያስቀምጡ።
- በየሶስት ወሩ የመፍታት ሙከራ (restore drill) ያድርጉ፤ የ`docs/ai-notes/freebuff/BACKUP_RESTORE.md` ትእዛዞችን ይከተሉ።
