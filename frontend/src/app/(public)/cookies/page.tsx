"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Cookie Policy",
    lastUpdated: "Last updated:",
    updatedDate: "June 2026",
    h1: "1. What Are Cookies",
    p1: "Cookies are small text files stored on your device by your web browser. They help us remember your preferences and improve your experience on the ZENOVA platform.",
    h2: "2. How We Use Cookies",
    p2: "We use essential cookies for authentication and session management, preference cookies to remember your settings, and analytics cookies to understand platform usage patterns. We do not use advertising or tracking cookies.",
    h3: "3. Managing Cookies",
    p3: "You can control cookies through your browser settings. Disabling essential cookies may affect platform functionality. Most browsers allow you to block or delete cookies from their privacy settings.",
    h4: "4. Third-Party Cookies",
    p4: "We use minimal third-party cookies from infrastructure providers for performance monitoring. These do not track you across other websites.",
    h5: "5. Contact",
    p5: "For cookie-related questions: privacy@zenova.edu",
  },
  am: {
    title: "የኩኪ መመሪያ",
    lastUpdated: "መጨረሻ የተሻሻለው፦",
    updatedDate: "ሰኔ 2026",
    h1: "1. ኩኪ ምንድን ነው",
    p1: "ኩኪ በድር አሳሽዎ በመሣሪያዎ ላይ የሚከማቹ ትናንሽ የጽሑፍ ፋይሎች ናቸው። ምርጫዎን እንድናስታውስ እና በZENOVA መድረክ ላይ ተሞክሮዎን ለማሻሻል ይረዱናል።",
    h2: "2. ኩኪዎችን እንዴት እንጠቀማለን",
    p2: "አስፈላጊ ኩኪዎችን ለማረጋገጥና ለክፍለ ጊዜ አስተዳደር፣ ቅንብሮችዎን ለማስታወስ የምርጫ ኩኪዎችን፣ እንዲሁም የመድረክ አጠቃቀም ልማዶችን ለመረዳት የትንታኔ ኩኪዎችን እንጠቀማለን። የማስታወቂያ ወይም የክትትል ኩኪዎችን አንጠቀምም።",
    h3: "3. ኩኪዎችን ማስተዳደር",
    p3: "ኩኪዎችን በአሳሽዎ ቅንብሮች መቆጣጠር ይችላሉ። አስፈላጊ ኩኪዎችን ማጥፋት የመድረኩን ተግባር ሊነካ ይችላል። አብዛኞቹ አሳሾች ኩኪዎችን ከግላዊነት ቅንብሮቻቸው ማገድ ወይም መሰረዝ ያስችላሉ።",
    h4: "4. የሶስተኛ ወገን ኩኪዎች",
    p4: "ለአፈጻጸም ክትትል ከመሠረተ ልማት አቅራቢዎች አነስተኛ የሶስተኛ ወገን ኩኪዎችን እንጠቀማለን። እነዚህ በሌሎች ድር ጣቢያዎች ላይ አይከታተሉዎትም።",
    h5: "5. አግኙን",
    p5: "ለኩኪ ጥያቄዎች፦ privacy@zenova.edu",
  },
  om: {
    title: "Imaammata Kukkii",
    lastUpdated: "Yeroo dhumaa haaromfame:",
    updatedDate: "Waxabajjii 2026",
    h1: "1. Kukkii Maali",
    p1: "Kukkii faayilii barreeffamaa xixiqqaa browserii weebiikeessan meeshaa keessan irratti kuusuudha. Filannoo keessan akka yaadannu fi muuxannoo keessan waltajjii ZENOVA irratti akka fooyyeessinu nu gargaaru.",
    h2: "2. Kukkii Akkamitti Akka Itti Fayyadamnu",
    p2: "Kukkii barbaachisoo mirkaneessa fi bulchiinsa yeroo tajaajilaa, kukkii filannoo qindaa'ina keessan yaadachuuf, fi kukkii xiinxalaa akkaataa itti fayyadama waltajjii hubachuuf fayyadamna. Kukkii beeksisaa yookaan hordoffii hin fayyadamnu.",
    h3: "3. Kukkii Bulchuu",
    p3: "Kukkii qindaa'ina browserii keessan irraa to'achuu dandeessu. Kukkii barbaachisoo dhaabuu tajaajila waltajjii dhiibbaa irratti qabaachuu danda'a. Browseriiwwan hedduun kukkii qindaa'ina dhuunfaa isaanii irraa dhorkuu yookaan haquu hayyamani.",
    h4: "4. Kukkii Qaamolee Sadaffaa",
    p4: "Hordoffii raawwatiinsaaf kukkii qaamolee sadaffaa murtaa'aa dhiyeessitoota bu'uura malli irraa fayyadamna. Isaan kunneen darbee darbee marsariitii biroo irratti isin hin hordofan.",
    h5: "5. Quunnamtii",
    p5: "Gaaffii kukkii ilaallatuuf: privacy@zenova.edu",
  },
  ti: {
    title: "ፖሊሲ ኩኪ",
    lastUpdated: "ኣብ መወዳእታ ዝተሓደሰ፦",
    updatedDate: "ሰነ 2026",
    h1: "1. ኩኪ እንታይ እዩ",
    p1: "ኩኪ ብወይብ ብራውዘርካ ኣብ መሳርሒኻ ዝኽዘኑ ንኣሽቱ ፋይላት ጽሑፍ እዮም። ምርጫታትካ ንምዝካርን ኣብ መድረኽ ZENOVA ተመክሮኻ ንምምሕያሽን ይሕግዙና።",
    h2: "2. ኩኪ ብኸመይ ንጥቀመሉ",
    p2: "ንምርግጋጽን ንምምሕዳር ክፍለ ግዜን ኣስፈላጊ ኩኪያት፣ ቅንብራትካ ንምዝካር ኩኪ ምርጫ፣ ከምኡውን ኣጠቓቕማ መድረኽ ንምርዳእ ኩኪ ትንተና ንጥቀመሉ። ኩኪ ማስታወቂያ ወይ ክትትል ኣይንጥቀመሉን።",
    h3: "3. ኩኪ ምምሕዳር",
    p3: "ኩኪ ብቅንብራት ብራውዘርኻ ክትቆጻጸሮ ትኽእል ኢኻ። ኣስፈላጊ ኩኪ ምስንፋፍ ኣብ ስራሕ መድረኽ ጽልዋ ክሕደር ይኽእል። መብዛሕትኦም ብራውዘራት ኩኪ ካብ ቅንብራት ብሕትዊነቶም ከም ዝዕግቱ ወይ ከም ዝስርዙ ይፈቕዱ።",
    h4: "4. ኩኪ ሳልሳይ ወገን",
    p4: "ንክትትል ኣፈጻጽማ ካብ ኣቕረብቲ መሰረት ስርዓት ንኣሽቱ ኩኪ ሳልሳይ ወገን ንጥቀመሉ። እዚኦም ኣብ ካልኦት መርበባት ዌብ ኣይከታተሉኻን።",
    h5: "5. ርክብ",
    p5: "ምስ ኩኪ እንትተሳሰሉ ሕቶታት፦ privacy@zenova.edu",
  },
}

export default function CookiesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <StaticPageLayout title={t.title}>
      <p><strong>{t.lastUpdated}</strong> {t.updatedDate}</p>

      <h2>{t.h1}</h2>
      <p>{t.p1}</p>

      <h2>{t.h2}</h2>
      <p>{t.p2}</p>

      <h2>{t.h3}</h2>
      <p>{t.p3}</p>

      <h2>{t.h4}</h2>
      <p>{t.p4}</p>

      <h2>{t.h5}</h2>
      <p>{t.p5}</p>
    </StaticPageLayout>
  )
}
