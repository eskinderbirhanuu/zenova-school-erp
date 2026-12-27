# ZENOVA UI ወደብ (Part 3) — ሪፖርት ደረጃ 1

ይህ ሪፖርት የመጀመሪያውን ደረጃ ይሸፍናል፦ **የዲዛይን ቶከኖችና የጋራ ክፍሎች ብቻ**። በባለቤቱ ውሳኔ መሰረት ገጾች ገና አልተቀየሩም።

- **ቅርንጫፍ፦** `arena/849b259d-zenova-school-erp` ብቻ። በሌላ ቅርንጫፍ ላይ ምንም ስራ አልተሰራም፤ force push አልተደረገም።
- **የደህንነት ታግ (ከለውጡ በፊት)፦** `arena-safety-pre-port-tokens-202612261143`
- **ያልተነኩ፦** የኋላ ክፍል (backend)፣ የፈቃድ (licence) ሎጂክ፣ የመግቢያ (auth) ሎጂክ፣ ዳታቤዝ፣ ማይግሬሽን፣ ዴፕሎይመንት። Alembic head አልተነካም።

## 1. ምን ተቀየረ

| ፋይል | ምን ያደርጋል |
|---|---|
| `frontend/src/styles/zenova-tokens.css` | የ S1–S13 የዲዛይን ቶከኖች፦ ቀለሞች (brand, ink, surface, canvas, line, ሁኔታዎች)፣ ፊደል፣ ክፍተት፣ ራዲየስ፣ ጥላ፣ እንቅስቃሴ። Light፣ Dark እና Glass (frosted) ብሎኮች አሉት። |
| `mobile-app/src/theme/tokens.ts` | ለሞባይል ተመሳሳይ ስሞችና እሴቶች (TypeScript)። |
| `frontend/src/app/globals.css` | ቶከኖቹን ያስመጣል፤ የቀለም ክፍሉን ለ Tailwind ያጋልጣል (ለምሳሌ `bg-surface`, `text-ink-700`)። ነባሩ HSL ቶከኖች አልተቀየሩም። |
| `frontend/src/lib/themes.ts` | Glass (frosted) በ `NEXT_PUBLIC_ZENOVA_GLASS=1` ብቻ ይታያል። ነባሪ፦ ጠፍቷል። |
| `frontend/src/components/layout/appearance-settings.tsx` | የምርጫ ዝርዝሩ Glassን ባንዲራው ሲጠፋ አይዘረዝርም። |
| `frontend/src/app/layout.tsx` | ከገጹ በፊት የሚሠራው ስክሪፕት የተከማቸ Glass ምርጫን ባንዲራው ጠፍቶ ከሆነ ወደ Auto ይመልሳል። |
| `frontend/src/components/ui/` | አዲስ የጋራ ክፍሎች፦ `Drawer`, `Stepper`, `Timeline`, `QRBlock`, `DigitalCard`። በ `index.ts` ወደ ውጭ ተላልፈዋል። |
| `frontend/src/test/` | `design-tokens.test.ts` (የዌብና የሞባይል ቶከኖች ተመሳሳይነት)፣ `shared-components.test.tsx`፣ `theme-glass-flag.test.ts`። |
| `docs/DESIGN_SYSTEM.md` | የቶከን ንድፍና የ Glass ባንዲራ ተጨምረዋል። |

## 2. ገጾች

**ምንም ገጽ አልተቀየረም።** ገጽ በገጽ ወደብ ማድረግ ከሚቀጥለው ደረጃ ነው፤ መጀመሪያ Login እና shell።

## 3. ውሳኔዎች

1. **ቶከኖች ሲለያዩ የመጨረሻው ስብስብ (S7–S13) ተመረጠ።** ሰባት ቶከኖች በንድፍ ፋይሎቹ መካከል ይለያዩ ነበር (ለምሳሌ `--warning`፣ `--ink-500`)። የመጨረሻዎቹ እሴቶች የጽሑፍ ንፅፅራቸው WCAG AA ያሟላል፦ ink-500 በ canvas ላይ 4.57:1፤ warning በ warning-bg ላይ 5.19:1።
2. **Glass = ያለው `frosted` ቴማ።** Glass የሚለውጠው ዳራውንና ግልጽ ገጽን ብቻ ነው፤ የዳታ ገጾች ሁልጊዜ ጠንካራ ናቸው (`docs/DESIGN_SYSTEM.md` ደንብ 3)።
   **⚠️ ለባለቤቱ፦** ይህ ቀደም ብሎ ለተጠቃሚዎች የሚታየውን Frosted ከምርጫ ዝርዝሩ ያስወግዳል። ባንዲራው ለመብራት `NEXT_PUBLIC_ZENOVA_GLASS=1` ያስፈልጋል። ይህ ትክክል መሆኑን ማረጋገጥ አለበት።
3. **የነባር HSL ቶከኖች አልተቀየሩም።** አዲሶቹ ስሞች ከነባሩ የቀለም ክፍሎች ጋር አይጋጩም (በፍለጋ ተረጋግጧል)። ስለዚህ ምንም የአሁን ገጽ ቀለም አይለወጥም።
4. **ሞባይልና ዌብ በአንድነት።** ሁለቱ ቶከን ፋይሎች በሙከራ ይነፃፀራሉ። አንዱ ሲቀየር ሌላውም መቀየር አለበት፤ ካልሆነ ሙከራው ይወድቃል።
5. **DigitalCard የትምህርት ቤት ካርድ ብቻ ነው።** ጀርባው «የመንግሥት መታወቂያ አይደለም» ይላል፤ የመንግሥት መታወቂያ አይመስልም።

## 4. ያልተገናኘ / ያልተሟላ

- **ገጾች አልተቀየሩም** (ውሳኔው)።
- **i18n:** የፊት-ለፊቱ ኮድ i18n ቁልፎች የሉትም። አዲሶቹ ክፍሎች ጽሑፍን በ props ይቀበላሉ (ነባሪ እንግሊዝኛ)። ገጾች ሲገናኙ ለእያንዳንዱ ጽሑፍ EN እና AM ቁልፎች ያስፈልጋሉ።
- **ፎንቶች:** ዲዛይኖቹ Google Fonts ይጠቀማሉ። ምርት ላይ Inter እና Noto Sans Ethiopic በአካባቢው መቅረብ አለባቸው (CDN አይደለም)። ይህ ገና አልተሠራም።
- **DigitalCard:** የCR80 መጠን (85.6 × 53.98 mm) በጥምርታ ብቻ ነው። ትክክለኛው የህትመት መጠን በህትመት ቅድመ-እይታ ገጽ ላይ `@page` ያስፈልገዋል።
- **QR:** `mfa-flow` እና የተማሪ ገጽ አሁንም `QRCodeCanvas` በቀጥታ ይጠቀማሉ። `QRBlock` ወደ እነሱ አልተዘዋወረም።
- **ሞባይል:** ቶከኖች ብቻ። ስክሪኖች አልተቀየሩም። `mobile-app` የ `node_modules` የለውም፤ TypeScript ለብቻው በ strict ሁነታ ተረጋግጧል።
- **paper፣ slate፣ high-contrast ቴማዎች** የራሳቸው ቶከን የላቸውም፤ ከLight ቶከኖች ይወርሳሉ። graphite እና carbon ግን የDark ቶከኖችን ይጠቀማሉ።

## 5. ማረጋገጫ

- `npx vitest run` — **52/52 ያልፋሉ** (ከ29 በፊት፤ 23 አዲስ ሙከራዎች)።
- `npx tsc --noEmit` — ንፁህ።
- `npx eslint` ለተቀየሩ ፋይሎች — ንፁህ።
- `mobile-app/src/theme/tokens.ts` በ `tsc --strict` — ንፁህ።
- Tailwind — የአዲሶቹ ክፍሎች ክፍሎች ሁሉ በCSS ውስጥ ተፈጥረዋል።
- **አልተደረገም፦** Playwright ስክሪንሾት (360/768/1280፣ light/dark፣ EN/AM)፣ axe፣ Lighthouse። በዚህ ሳንድቦክስ headless አሳሽ ይቆማል፤ ስለዚህ ይህ በአሳሽ ባለው አካባቢ መደረግ አለበት።

## 6. Backlog (ቅድሚያ በቅደም ተከተል)

1. የባለቤቱ ውሳኔ፦ Glass ባንዲራው ጠፍቶ ይቀጥል ወይስ ይብራ (ከላይ ⚠️)።
2. Login እና shell ወደብ (ቀጣዩ ገጽ)።
3. ፎንቶችን በአካባቢው ማቅረብ (Inter እና Noto Sans Ethiopic)።
4. i18n ቁልፎች EN/AM ለአዲሶቹ ክፍሎች ጽሑፎች።
5. የህትመት መጠን ለ DigitalCard (`@page`፣ CR80 በ mm)።
6. ነባር Button፣ Input እና ሌሎች የጋራ ክፍሎች ወደ ቶከኖቹ ማዛወር (አሁን በHSL ቶከኖች ላይ ናቸው)።
7. ነባር QR አጠቃቀሞችን ወደ `QRBlock` ማዛወር።
8. paper፣ slate፣ high-contrast ቴማዎች የራሳቸው ቶከን ይፈልጋሉ?
9. Playwright ስክሪንሾት፣ axe እና Lighthouse በአሳሽ ባለው አካባቢ።

## 7. ደረጃ 2 — የስህተት ገጾች (404 / offline)

ባለቤቱ ይህን መርጠዋል። ገጾቹ የመግቢያ (auth) ወይም የራውቲንግ ሎጂክ አይነኩም።

| ፋይል | ምን ተደረገ |
|---|---|
| `frontend/src/components/ui/error-page.tsx` | የጋራ `ErrorPage` ክፍል፤ በቶከኖች ላይ። ሁለቱም ገጾች ይጠቀማሉ። |
| `frontend/src/app/not-found.tsx` | 404 ገጽ በአዲሱ ዲዛይን። «Go to Login» ወደ **«ወደ መነሻ ሂድ»** (`/`) ተቀይሯል፤ ፕሮክሲው ለተጠቃሚው ትክክለኛውን ቦታ ይወስናል። |
| `frontend/src/app/offline/page.tsx` | **አዲስ** የ offline ገጽ። ምንም የውሸት ዳታ አያሳይም። «እንደገና ሞክር» ኢንተርኔት ሲመለስ ብቻ ይሠራል። |
| `frontend/src/test/error-pages.test.tsx`, `offline-page.test.tsx` | 10 ሙከራዎች። |

**ምንም ለውጥ ያልተደረገባቸው፦** ፕሮክሲው (`src/proxy.ts`)፣ `PUBLIC_ROUTES` (`src/config/roles.ts`)፣ `sw.js`፣ `error.tsx` እና `global-error.tsx`።

### ⚠️ ሁለት ነገሮች ባለቤቱ መወሰን አለበት

1. **`/offline` ለመግቢያ ሳይጠይቅ መድረስ ይገባዋል?** አሁን `/offline` በ`PUBLIC_ROUTES` ውስጥ የለም፤ ስለዚህ ያለ መግቢያ ኩኪ ሲጠየቅ ወደ መግቢያ ገጽ ይመለሳል። Service worker `/offline`ን ቅድመ-ተጭኖ ያስቀምጣል፤ ነገር ግን ለተጠቃሚ ሊያሳየው የሚችለው ያ ገጽ መግቢያ ወደ ሆነበት ቦታ ከተመለሰ ብቻ ነው። ይህ **auth-adjacent** ለውጥ ነው (የመንገድ መዳረሻ ደንብ)፤ ስለዚህ በባለቤቱ ግልጽ ምርጫ ብቻ ይደረጋል።
2. **Service worker የመዳረሻ መመለሻ (fallback)** አሁን `/` ይጠቀማል፤ `/offline` አይደለም። ለውጡ ከተወሰነ `sw.js`ን መቀየር ያስፈልጋል።

### ያልተሟላ

- **i18n:** ጽሑፎቹ በ EN እና AM ተዘጋጅተዋል፤ ነገር ግን የቋንቋ መቀየሪያ ገና የለም። ስለዚህ እንግሊዝኛ ብቻ ይታያል።
- **500 ገጽ** (`error.tsx`፣ `global-error.tsx`) ገና በአሮጌው ዲዛይን ነው። በዚህ ደረጃ ውስጥ አልነበረም።
- **ማረጋገጫ:** vitest 62/62 ያልፋሉ (ከ52 በፊት)፤ `tsc --noEmit` እና `eslint` ለተቀየሩ ፋይሎች ንፁህ። `next build` አልተደረገም፤ ስክሪንሾቶችም (Playwright) አልተወሰዱም።

## 8. የአማርኛ ፎንት — በአካባቢ ተካቷል

- `@fontsource/noto-sans-ethiopic@6.0.0` (OFL-1.1) በ `frontend/package.json` ተጨምሯል (መሰረታዊ ለውጥ ብቻ፤ ሌላ ጥቅል አልተነካም)።
- `frontend/src/app/layout.tsx`: 400፣ 500፣ 700 ክብደቶች ከመተግበሪያው ጋር ይጫናሉ። **CDN የለም።**
- Tokens (`--font-ge`) ቀድሞ `Noto Sans Ethiopic`ን ይጠቅሳል፤ አሁን የሚገኝ ፋይል አለው።
- ማረጋገጫ: tsc ✔ eslint ✔ vitest 62/62 ✔

## 9. የEN / አማርኛ አቀራረብ — ውሳኔ

**ውሳኔ:** የቋንቋ ቁልፍ በ`localStorage` (`zenova-lang`፣ ነባሪ `en`) ይቀመጣል። ጽሑፍ `t(en, am)` በሚባል አጋዥ ተግባር ይጻፋል። ይህ ቀላል ነው፤ ቤተ-መጽሐፍት አይጨመርም፤ ገጾችን ሲቀይሩ ከ`en`/`am` ጥንድ ጋር ይጣጣማል።

- ለ`ErrorPage` እና ለ`offline` ገጾች ጥንዶቹ **ቀድሞ ተዘጋጅተዋል**፤ ቋንቋ መቀየሪያው ሲመጣ በቀጥታ ይሠራሉ።
- ቋንቋ መቀየሪያው **የመጀመሪያው ገጽ ከመለወጡ በፊት** ይተገበራል (በገጽ 1 Login/shell ወይም በመጀመሪያው ዳሽቦርድ ላይ)።
- ያልተተረጎመ ጽሑፍ ቢቀር በእንግሊዝኛ ያሳያል፤ ባዶ አይሆንም።

## 10. ክፍት ጥያቄ — `/offline` የመንገድ መዳረሻ (auth)

- ባለቤቱ በ`ask_user` ሁለት ጊዜ ጠይቀን ነበር፤ በመጀመሪያው በነጻ ጽሑፍ ምላሽ ሰጡ (ለውሳኔ ግልጽ ምርጫ አይደለም)፣ ሁለተኛው ጥያቄ ግን ተዘለለ።
- **ስለዚህ `/offline` ወደ `PUBLIC_ROUTES` አልተጨመረም።** `src/proxy.ts` እና `src/config/roles.ts` አልተቀየሩም።
- ውጤት፦ ኢንተርኔት ጠፍቶ ያለ መግቢያ ኩኪ ሲደረስ ተጠቃሚው ወደ መግቢያ ይመለሳል። ይህ ለ`/offline` ገጽ እስከ ውሳኔ ድረስ ክፍተት ነው።
- ውሳኔ ከተሰጠ በኋላ ለውጡ አንድ መስመር ብቻ ነው፤ ነገር ግን በባለቤቱ ግልጽ ምርጫ ብቻ ይደረጋል።

## 11. ቀጣይ ደረጃዎች

1. ባለቤቱ በ`/offline` ጥያቄ ላይ ይወስን።
2. Glass ለጊዜው ጠፍቶ ይቆያል (`NEXT_PUBLIC_ZENOVA_GLASS` ካልተዘጋጀ)። ባለቤቱ ለማብራት ከፈለገ ይንገረን።
3. ቋንቋ መቀየሪያ + `t()` አጋዥ ተግባር (ዳሽቦርድ ሳይነካ)።
4. የጋራ ክፍሎች፦ AppShell፣ Button፣ Input፣ Select፣ Card፣ Tabs፣ Dialog፣ Toast፣ Skeleton፣ EmptyState፣ StatCard፣ DataTable፣ Avatar፣ Form፣ StatusBadge።
5. Login እና shell — auth-adjacent ስለሆነ ከመጀመራቸው በፊት ባለቤቱ ግልጽ ምርጫ ያስፈልገዋል።

## 12. ደረጃ 3 — የ500 ስህተት ገጾች እና የጋራ ክፍሎች ሁኔታ

**የጋራ ክፍሎች:** ቁልፍ፣ ግቤት፣ ምርጫ፣ ካርድ፣ ትሮች፣ መስኮት፣ ቶስት፣ ጭነት (skeleton)፣ ባዶ ሁኔታ፣ StatCard፣ DataTable፣ Avatar፣ Form እና StatusBadge **ቀድሞ በ`components/ui` ውስጥ አሉ**። ስለዚህ አዲስ መፍጠር አላስፈለገም።
- **የሚቀረው AppShell** (ዋናው የገጽ ፍሬም) ብቻ ነው። ይህ የ«መግቢያ እና shell» ደረጃ አካል ስለሆነ auth-adjacent ነው፤ ማጽደቅ ይጠብቃል።

**ይህ ደረጃ የተሠራው፦**
- `components/ui/error-page.tsx`: `ErrorPage` አሁን `as="div"` ይቀበላል። በሌላ `<main>` ውስጥ ሲሆን ሁለተኛ `<main>` እንዳይፈጠር።
- `components/ui/error-fallback.tsx`: ለ20 ያህል የክፍል ስህተት ገጾች (segment error) የሚጠቀመው ገጽ በአዲሱ ዲዛይን ተተካ። ተመሳሳይ props ናቸው፤ ለውጡ በአንድ ቦታ ነው። EN + አማ ጽሁፍ በአንድ ነገር ውስጥ።
- `app/global-error.tsx`: የመጨረሻ የስህተት ገጽ። የመተግበሪያው CSS እና ፎንት **አይጫኑም** (root layout ስለሚተካ)፤ ስለዚህ ቀለሞች በቀጥታ ተጽፈዋል። **ክፍተት:** አማርኛ በዚህ ገጽ ላይ የፎንቱ ፋይል ስለማይጫን የስርዓት ፎንት ይጠቀማል። ይህ ገጽ ብዙ ጊዜ አይታይም።
- `test/error-fallback.test.tsx`: 5 ሙከራዎች።

**ማረጋገጫ:**
- vitest: 67/67 ያልፋሉ (ከ62 በፊት)
- `tsc --noEmit` ✔ · eslint ✔ · `next build` ✔ (ሙሉ ግንባታ ተጠናቋል)
- ቪዥዋል ቼክ በ360/768/1280 px **አልተደረገም**። ለዚህ ሥራ ቅድመ-እይታ ስክሪን ያስፈልጋል።

**ቀጣይ:** `/offline` ፍቀድ/ተወው (የባለቤቱ ውሳኔ)፣ የቋንቋ መቀየሪያ፣ መግቢያ እና shell (ማጽደቅ)፣ ቪዥዋል ቼክ።

## 13. የቋንቋ መቀየሪያ (EN / አማርኛ) — ተጨምሯል

- `frontend/src/lib/i18n.ts`: ቋንቋው በመሣሪያው ላይ በ`zenova-lang` ይቀመጣል። ነባሪው **እንግሊዝኛ** ነው። `pick(copy, lang)` ጽሁፍ ይመርጣል። ሁለቱም ቅጂዎች መሰጠት አለባቸው።
- `frontend/src/components/layout/language-switch.tsx`: «English» / «አማርኛ» አዝራሮች። በ**ቅንብሮች (Appearance)** ገጽ ላይ ይታያል።
- ቋንቋውን የሚከተሉ ገጾች፦ **404**፣ **offline**፣ እና **የክፍል ስህተት** ገጽ (`error-fallback`)።
- **አሁንም እንግሊዝኛ ብቻ:** የመጨረሻ ስህተት ገጽ (`global-error`)። ከመተግበሪያው ውጭ ስለሆነ ቋንቋ ለመለወጥ ተጨማሪ ስራ ይፈልጋል።
- **ያልተለወጡ ገጾች፦** ሌሎች ገጾች ገና እንግሊዝኛ ናቸው። በሚተረጉሙበት ጊዜ `pick()` ይጠቀማሉ።
- `<html lang>` አሁንም `en` ነው። ይህ ቅንጅት የሚቀየረው ገጹ ሲተረጎም ነው።

**ማረጋገጫ:** vitest 74/74 ✔ · tsc ✔ · eslint ✔ · `next build` ✔ · ቪዥዋል ቼክ አልተደረገም።

**ቀጣይ:** `/offline` ፍቀድ/ተወው (ውሳኔ)፣ መግቢያ እና shell (ማጽደቅ)፣ ቀሪ ገጾች በቋንቋ።

## 14. `/offline` — ባለቤቱ ፈቅደዋል (ተተግብሯል)

- **ውሳኔ:** «ፍቀድ» — በ`ask_user` ቁልፍ ተመርጧል።
- **ለውጥ:** `frontend/src/config/roles.ts` → `PUBLIC_ROUTES` ውስጥ `/offline` ተጨምሯል። ሌላ የመግቢያ ሎጂክ አልተነካም።
- **ውጤት:** ኢንተርኔት ጠፍቶ መግቢያ ያልገባ ተጠቃሚ `/offline` ገጽ ያያል። የ`proxy.ts` የመግቢያ ፍተሻ አልተቀየረም።
- **ፈተና:** `src/test/offline-route.test.ts` — `/offline` ክፍት ነው፤ `/login` ክፍት ነው፤ `/parent` እና `/student/...` አሁንም የተጠበቁ ናቸው፤ `/offlinex` ክፍት አይደለም።
- **ማረጋገጫ:** vitest 76/76 ✔ · tsc ✔ · eslint ✔ · `next build` ✔ · በእውነተኛ አሳሽ (ኢንተርኔት ጠፍቶ) አልተፈተነም።

**ቀጣይ:** መግቢያ እና shell (ማጽደቅ ያስፈልገዋል)፣ ከዚያ ገጽ በገጽ።

## 15. መግቢያ (Login) እና Shell — ተተግብሯል (በባለቤቱ ማጽደቅ)

**ማጽደቅ:** «አዎ፣ መግቢያው እና shell አሁን ይቀየሩ» — በ`ask_user` ቁልፍ ተመርጧል።

**መግቢያ** (`src/app/(public)/login/page.tsx`)
- የተቀየረው **ገጽታው ብቻ** ነው። ቅጾቹ፣ `name` ባህሪያቱ፣ የ`submit` ቁልፉ፣ የመግቢያ ሎጂክ፣ MFA እና passkey ፍሰቶች አልተነኩም።
- ቀለሞች ወደ ቶከኖች ተቀይረዋል፤ ጨለማ ቴማ በራሱ ይሰራል። ከ`md` በላይ የምርት ፓነል (ከ s1 ዲዛይን) ይታያል።
- EN/አማርኛ ጽሁፍ፤ የቋንቋ መቀየሪያ ከቴማ መቀየሪያው አጠገብ።
- የሰርቨር መልዕክቶች እንደተላኩ ይታያሉ። የስህተት ሳጥኑ `role="alert"` አለው።
- ሙከራዎች፦ 3 (ቅጾች፣ ቋንቋ፣ የስህተት መልዕክት)።

**Shell** (`src/components/layout/role-layout.tsx`)
- የ`glass` ክፍሎች ወደ ቶከን ገጽታዎች ተቀይረዋል (`bg-surface`)። ገባሪ የምናሌ ንጥል `brand` ቶከኖችን ይጠቀማል።
- የ**Control Center** ገጽታ እና የ**የእያንዳንዱ ሚና ቀለም** (ROLE_ACCENT) አልተነኩም።
- የ shell ጽሁፎች (ዝለል፣ ዋና ምናሌ፣ ውጣ፣ ፍለጋ፣ የጎን አሞሌ ዘርጋ/ጠቅልል፣ ...) በ EN/አማ።
- በ header ውስጥ የቋንቋ መቀየሪያ (ከ`sm` በላይ)።
- ሙከራዎች፦ 2 (የእንግሊዝኛ እና የአማርኛ መለያዎች፣ ይዘቱ ይታያል)።
- **ያልተተረጎመ** (ለሚቀጥሉት ገጾች)፦ የትእዛዝ መስኮት (⌘K) ጽሁፎች እና «Breadcrumb» መለያ። MfaFlow (auth ክፍል) ላይ «Verify & Sign In» አሁንም እንግሊዝኛ ነው — ይህ ክፍል ለብቻው አልተነካም።

**ያልተለወጠ (በትእዛዝ)**: የ`RoleGuard`፣ የ`RouteGroupShell`፣ የመውጣት ሎጂክ፣ የፈቃዶች ዝርዝር፣ የራውቲንግ፣ የAPI ጥሪዎች።

**ማረጋገጫ:** vitest (ሁሉም) ✔ · tsc ✔ · eslint ✔ · `next build` ✔ · በእውነተኛ ስክሪን 360/768/1280 **አልተፈተነም**።

**ቀጣይ:** ቪዥዋል ቼክ (ቅድመ-እይታ ስክሪን)፣ ከዚያ ገጽ በገጽ — ወላጅ መጀመሪያ።
