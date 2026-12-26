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
