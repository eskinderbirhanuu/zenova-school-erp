"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Terms of Service",
    lastUpdated: "Last updated:",
    updatedDate: "June 2026",
    h1: "1. Acceptance of Terms",
    p1: "By accessing or using the ZENOVA platform, you agree to be bound by these Terms of Service. If you do not agree, do not use the platform.",
    h2: "2. Service Description",
    p2: "ZENOVA provides a cloud-based school management platform including attendance tracking, academic records, financial management, communications, analytics, and related services.",
    h3: "3. User Obligations",
    p3: "Schools are responsible for maintaining accurate data, ensuring authorized access only, and complying with applicable education and data protection laws.",
    h4: "4. Service Level",
    p4: "ZENOVA commits to 99.9% platform uptime, excluding scheduled maintenance. Credits apply for verified downtime exceeding this threshold under the enterprise agreement.",
    h5: "5. Limitation of Liability",
    p5: "ZENOVA's liability is limited to the fees paid in the 12 months preceding a claim. The platform is provided \u201cas is\u201d with all faults.",
    h6: "6. Termination",
    p6: "Either party may terminate with 30 days written notice. Upon termination, customer data is exported and deleted per the data processing agreement.",
  },
  am: {
    title: "የአገልግሎት ውሎች",
    lastUpdated: "መጨረሻ የተሻሻለው፦",
    updatedDate: "ሰኔ 2026",
    h1: "1. ውሎችን መቀበል",
    p1: "የZENOVA መድረክን በመግባት ወይም በመጠቀም በእነዚህ የአገልግሎት ውሎች የተያዙ እንደሚሆኑ ይስማማሉ። ካልስማሙ መድረኩን አይጠቀሙ።",
    h2: "2. የአገልግሎት መግለጫ",
    p2: "ZENOVA በክላውድ ላይ የተመሠረተ የትምህርት ቤት አስተዳደር መድረክ ያቀርባል፤ ይህም የመገኘት ክትትል፣ የትምህርት መዝገቦች፣ የፋይናንስ አስተዳደር፣ ግንኙነት፣ ትንታኔ እና ተዛማጅ አገልግሎቶችን ይጨምራል።",
    h3: "3. የተጠቃሚ ግዴታዎች",
    p3: "ትምህርት ቤቶች ትክክለኛ መረጃ የማቆየት፣ የተፈቀደ መዳረሻ ብቻ የማረጋገጥ እና ሊፈጸሙ ከሚገባቸው የትምህርትና የመረጃ ጥበቃ ሕጎች ጋር የመጣጣም ኃላፊነት አላቸው።",
    h4: "4. የአገልግሎት ደረጃ",
    p4: "ZENOVA ከታቀዱ የጥገና ሥራዎች በስተቀር 99.9% የመድረክ ዝግጁነት ቃል ይገባል። ከዚህ ገደብ በላይ የተረጋገጠ የአገልግሎት መቋረጥ ካጋጠመ በድርጅት ስምምነት መሠረት ክፍያ ማካካሻ ይተገበራል።",
    h5: "5. የኃላፊነት ገደብ",
    p5: "የZENOVA ኃላፊነት ከይገባኛል ጥያቄው በፊት በተመለሱ 12 ወራት ውስጥ ከተከፈሉ ክፍያዎች በላይ አይሻገርም። መድረኩ በሁሉም ችግሮቹ \u201cእንዳለ\u201d ይቀርባል።",
    h6: "6. ማቋረጥ",
    p6: "ማንኛቸውም ወገን በ30 ቀን የጽሁፍ ማስታወቂያ ስምምነቱን ማቋረጥ ይችላል። ስምምነቱ ሲቋረጥ የደንበኛው መረጃ በመረጃ አያያዝ ስምምነት መሠረት ወደ ውጭ ይተላለፍና ይሰረዛል።",
  },
  om: {
    title: "Waliigaltee Tajaajilaa",
    lastUpdated: "Yeroo dhumaa haaromfame:",
    updatedDate: "Waxabajjii 2026",
    h1: "1. Waliigaltee Fudhachuu",
    p1: "Waltajjii ZENOVA seenuun yookaan itti fayyadamuun waliigaltee tajaajilaa kanaaf akka hidhamtan ni walii galtu. Yoo walii hin galle, waltajjii hin fayyadaminaa.",
    h2: "2. Ibsa Tajaajilaa",
    p2: "ZENOVA waltajjii bulchiinsa mana barumsaa kan duumessa irratti hundaa'e dhiyeessa; isaanis hordoffii argannaa, galmeewwan barnootaa, bulchiinsa faayinaansii, quunnamtii, xiinxala fi tajaajiloota biroo walitti qabatee dhiyeessa.",
    h3: "3. Dirqama Fayyadamtootaa",
    p3: "Manneen barnootaa daataa sirrii qabachuu, argama eeyyamame qofa mirkaneessuu, fi seerota barnootaa fi eeguu daataa ilaallatan kabajuu itti gaafatamtooti.",
    h4: "4. Sadarkaa Tajaajilaa",
    p4: "ZENOVA suphaa tajaajilaa 99.9% kan suphaa yeroo qophaa'e malee waadaa gala. Yoo tajaajilli akka mirkanaa'etti darbee kana caale, waliigaltee daldalaa bu'uura godhachuun kaffaltii deebii ni raawwatama.",
    h5: "5. Daangaa Itti Gaafatamummaa",
    p5: "Itti gaafatamummaan ZENOVA kaffaltii ji'oota 12 kan gaaffii dura kaffalameen daangeffama. Waltajjiin sun \u201cakka inni jirutti\u201d dogoggora hunda waliin dhiyaata.",
    h6: "6. Xumuruu",
    p6: "Gareen kamiyyuu beeksisa barreeffamaa guyyaa 30n waliigaltee xumuruu danda'a. Yeroo xumuramu, daataan maamila waliigaltee qabachuu daataa irratti hundaa'uun alatti baafamee haqama.",
  },
  ti: {
    title: "ውልቕ ኣገልግሎት",
    lastUpdated: "መወዳእታ ምሕዳስ:",
    updatedDate: "ሰነ 2026",
    h1: "1. ውልቕ ምቕባል",
    p1: "ናብ መድረኽ ZENOVA ብምእታው ወይ ብምጥቃም ብዞም ውልቕ ኣገልግሎት ክትቕየድ ትሰማማዕ ኢኻ። እንተዘይሰማማዕካ፣ ነቲ መድረኽ ኣይትጠቐም።",
    h2: "2. መግለጺ ኣገልግሎት",
    p2: "ZENOVA ኣብ ክላውድ ዝተመስረተ ናይ ቤት ትምህርቲ ምሕደራ መድረኽ ይህብ፤ እዚ ኸኣ ምክትታል ተሳትፎ፣ መዝገብ ትምህርቲ፣ ምሕደራ ፋይናንስ፣ ርክብ፣ ምትንታኔን ተዛማዲ ኣገልግሎታትን የጠቕም።",
    h3: "3. ግዴታታት ተጠቀምቲ",
    p3: "ቤታት ትምህርቲ ትኽክለኛ ሓበሬታ ምሓዝ፣ ፍቑድ መእተዊ ጥራይ ምርግጋጽ፣ ከምኡውን ምስ ዝወሃቡ ሕግታት ትምህርትን ሓለዋ ሓበሬታን ምስምማዕ ሓላፍነት ኣለዎም።",
    h4: "4. ደረጃ ኣገልግሎት",
    p4: "ZENOVA ካብ ዝተመደበ ጽገና ከኣ ብስተቀር 99.9% ተገኝነት መድረኽ ቃል ይኣቱ። ካብዚ ገደብ ዝሓለፈ ዝተረጋገጸ ዕረፍቲ ኣገልግሎት እንተፈጺሙ፣ ብመሰረት ስምምዕ ድርጅት ርእሰ ምክፋል ይትግበር።",
    h5: "5. ገደብ ሓላፍነት",
    p5: "ሓላፍነት ZENOVA ኣብቲ ካብ ዕዳ ቅድሚ ዝሓለፉ 12 ኣዋርሕ ዝተኸፈለ ክፍሊት ጥራይ ተደሊፉ እዩ። መድረኹ ብኹሉ ጕድኣቱ \u201cከም ዘሎ\u201d ይቀርብ።",
    h6: "6. ምቋራጽ",
    p6: "ዝኾነ ወገን ብ30 መዓልቲ ጽሑፋዊ መግለጺ ስምምዕ ክቕርጽ ይኽእል። ምስ ተቐረጸ፣ ሓበሬታ ዓሚል ብመሰረት ስምምዕ ኣሰራርሓ ሓበሬታ ናብ ወጻኢ ተደልዩ ይስረዝ።",
  },
}

export default function TermsPage() {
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

      <h2>{t.h6}</h2>
      <p>{t.p6}</p>
    </StaticPageLayout>
  )
}
