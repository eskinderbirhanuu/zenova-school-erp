# በExpo እንዴት እንደሚታይ (ZENOVA Mobile v2.0.0)

## 1. ፍሰቱ (አንድ ጊዜ ብቻ የሚዘጋጅ)

1. **Control Center URL** ይስጡ (አካባቢዎ ከሆነ የPCዎ የLAN አድራሻ)፦
   `mobile-app/.env.local` ፋይል ፍጠሩና ይህን ይጻፉ (አድራሻውን በራስዎ ይተኩ)፦
   ```
   EXPO_PUBLIC_CONTROL_CENTER_URL=http://<PC-LAN-IP>:8080
   ```
   `.env.local` በ`git` አይካተትም (`.gitignore` ውስጥ ነው)። በአፑ ውስጥ **Advanced settings** ላይ በመጻፍም መቀየር ይቻላል — ምንም አድራሻ በኮድ ውስጥ አልተቀበረም።
2. የሚከተሉትን ያስኪዱ፦
   ```
   cd mobile-app
   npm install
   npx expo start
   ```
3. በስልክዎ **Expo Go** ይክፈቱና በቴርሚናሉ ላይ የሚታየውን QR ኮድ ይቃኙ።
   - ስልኩና ኮምፒውተሩ በ**አንድ Wi‑Fi** ላይ መሆን አለባቸው።
   - Wi‑Fi ካገደው በቴርሚናሉ ላይ `w` ተጭነው በብራውዘር ይክፈቱ፣ ወይም `npx expo start --tunnel` ይጠቀሙ።

## 2. በስልኩ ላይ የማይሰሩ ነገሮች (Expo Go)

| ነገር | በExpo Go | መፍትሔ |
| --- | --- | --- |
| ካሜራ/QR ስካነር | ይሰራል (expo-camera በExpo Go ውስጥ አለ) | — |
| SecureStore | ይሰራል (expo-secure-store) | — |
| Push notifications | የራሱ Firebase ፕሮጀክት ይፈልጋል | ያለpush አፑ በin-app ማሳወቂያ ይሰራል |
| Native build features | የሉም | `npx expo run:android` ወይም EAS dev build (`eas.json` → `development`) |

## 3. የሙከራ ትምህርት ቤትና መግቢያዎች

- የትምህርት ቤት ኮድ፦ በሰርቨሩ ላይ የተመዘገበው ኮድ (ለምሳሌ `SCHOOL1`)
- የሙከራ ተጠቃሚዎች (synthetic)፦
  - Director `director.demo@zenova.app`
  - Student `student.demo@zenova.app`
  - Parent `parent.demo@zenova.app`
  - Teacher `teacher.demo@zenova.app`

## 4. ስሪት 2.0.0 ማስታወሻ

- Control Center `minimum_version` አሁንም 1.0.0 ላይ ይቆይ — v1 እንዲሰራ እና v2 እንዳይዘጋ።
- v2 ን በግድ ማስገደድ ሲፈለግ `minimum_version = 2.0.0` ያድርጉ፤ የቀድሞው አፕ ወዲያው "Update required" ያሳያል።

## 5. የሚታዩ ስክሪኖች

- መጀመሪያ፦ ትምህርት ቤት ፍለጋ → መግቢያ → MFA → የሚና መነሻ ገጽ
- **Director**፦ Today at school፣ ክፍል-በክፍል መገኘት፣ ባህርይ፣ አደጋ ላይ ያሉ ተማሪዎች፣ ካላንደር
- **Parent**፦ ልጆች፣ ZENOVA Pay ካርድ፣ ክፍያ፣ ደረሰኞች፣ ውጤቶች፣ ውጤት ካርድ፣ ቻት፣ ባህርይ
- **Student**፦ ዛሬ፣ ትምህርት ሰንጠረዥ፣ መታወቂያ ካርድ (QR)፣ ውጤት ካርድ፣ ቻት፣ ባህርይ፣ ዋሌት
- **Teacher**፦ ዛሬ፣ መገኘት መዝገብ (offline queue)፣ ካርድ ስካን + የባህርይ ማስታወሻ፣ ሮስተር፣ ቻት
