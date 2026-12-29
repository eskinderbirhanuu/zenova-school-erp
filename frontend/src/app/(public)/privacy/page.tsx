"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Privacy Policy",
    lastUpdated: "Last updated:",
    updatedDate: "June 2026",
    h1: "1. Information We Collect",
    p1: "ZENOVA collects personal information necessary to operate the school management platform, including student records, staff data, parent contact details, and academic performance data. All data is provided directly by authorized school administrators.",
    h2: "2. How We Use Information",
    p2: "Data is used exclusively to provide and improve ZENOVA platform services: attendance tracking, academic record keeping, financial management, communication between stakeholders, and regulatory compliance reporting.",
    h3: "3. Data Security",
    p3: "We implement SOC 2-grade security controls including encryption at rest and in transit, role-based access control, and continuous monitoring. Data is stored in ISO 27001-certified data centers.",
    h4: "4. Data Retention",
    p4: "School data is retained for the duration of the service agreement plus any additional period required by applicable law. Upon termination, data is securely deleted within 90 days unless legal retention obligations apply.",
    h5: "5. Your Rights",
    p5: "Schools and individuals may request access to, correction of, or deletion of their personal data by contacting their school administrator or our Data Protection Officer at dpo@zenova.edu.",
    h6: "6. Contact",
    p6: "For privacy-related inquiries: privacy@zenova.edu",
  },
  am: {
    title: "የግላዊነት መመሪያ",
    lastUpdated: "መጨረሻ የተሻሻለው፦",
    updatedDate: "ሰኔ 2026",
    h1: "1. የምንሰበስበው መረጃ",
    p1: "ZENOVA የትምህርት ቤት አስተዳደር መድረኩን ለማስኬድ አስፈላጊ የሆነ የግል መረጃን ይሰበስባል፣ እነዚህም የተማሪ መዝገቦች፣ የሰራተኛ መረጃ፣ የወላጅ የመገናኛ ዝርዝሮች እና የትምህርት አፈጻጸም መረጃ ናቸው። ሁሉም መረጃ የሚሰጠው በቀጥታ በተፈቀደላቸው የትምህርት ቤት አስተዳዳሪዎች ነው።",
    h2: "2. መረጃውን እንዴት እንጠቀማለን",
    p2: "መረጃው የሚያገለግለው የZENOVA መድረክ አገልግሎቶችን ለማቅረብና ለማሻሻል ብቻ ነው፦ የመገኘት ክትትል፣ የትምህርት መዝገብ አያያዝ፣ የፋይናንስ አስተዳደር፣ በባለድርሻ አካላት መካከል የመገናኛ እና የቁጥጥር ተገዢነት ሪፖርት ማድረግ።",
    h3: "3. የመረጃ ደህንነት",
    p3: "በማከማቻም ሆነ በማስተላለፍ ላይ ምስጢራዊነት፣ በሚና ላይ የተመሠረተ የመዳረሻ ቁጥጥር እና ቀጣይ ክትትልን ጨምሮ በSOC 2 ደረጃ የደህንነት ቁጥጥሮችን እንተገብራለን። መረጃው በISO 27001 የተረጋገጡ የመረጃ ማዕከላት ውስጥ ይከማቻል።",
    h4: "4. የመረጃ ማቆያ",
    p4: "የትምህርት ቤት መረጃ ለአገልግሎት ስምምነቱ ወቅት እንዲሁም በሚመለከት ሕግ ለሚፈቀደው ተጨማሪ ጊዜ ይቀመጣል። ስምምነቱ ሲያበቃ ሕጋዊ የማቆያ ግዴታ ካልተፈጠረ በስተቀር መረጃው በ90 ቀናት ውስጥ በደህንነት ይሰረዛል።",
    h5: "5. መብቶችዎ",
    p5: "ትምህርት ቤቶችና ግለሰቦች የግል መረጃቸውን የማግኘት፣ የማስተካከል ወይም የመሰረዝ ጥያቄ የትምህርት ቤት አስተዳዳሪያቸውን ወይም የመረጃ ጥበቃ ኃላፊያችንን በ dpo@zenova.edu በማግኘት ማቅረብ ይችላሉ።",
    h6: "6. አግኙን",
    p6: "ለግላዊነት ጥያቄዎች፦ privacy@zenova.edu",
  },
  om: {
    title: "Imaammata Dhuunfaa",
    lastUpdated: "Yeroo dhumaa haaromfame:",
    updatedDate: "Waxabajjii 2026",
    h1: "1. Odeeffannoo Nuti Sassaabnu",
    p1: "ZENOVA odeeffannoo dhuunfaa sagantaa bulchiinsa mana barumsaa hojjechiisuuf barbaachisu sassaaba; isaanis galmeewwan barattootaa, odeeffannoo hojjettootaa, bal'ina quunnamtii maatii, fi odeeffannoo raawwii barnootaa dabalatee. Odeeffannoon hundi kallattiin bulchitoota mana barumsaa eeyyamaniin dhiyaata.",
    h2: "2. Odeeffannoo Akkamitti Akka Itti Fayyadamnu",
    p2: "Daataan tajaajiloota waltajjii ZENOVA dhiyeessuu fi fooyyessuuf qofa tajaajila: hordoffii argannaa, galmee barnootaa qabachuu, bulchiinsa faayinaansii, waliin dubbii qaamolee dhimmi ilaallatu gidduu, fi gabaasa kabajaa seeraa.",
    h3: "3. Nageenya Daataa",
    p3: "To'annoo nageenyaa sadarkaa SOC 2 kan akka iccitii kuusaa fi dabarsa keessatti, to'annoo argama gahee irratti hundaa'e, fi hordoffii itti fufiinsa qabu hojiirra oolchina. Daataan kuusaa daataa ISO 27001 mirkanaa'an keessatti kuufama.",
    h4: "4. Daataa Turuu",
    p4: "Daataan mana barumsaa yeroo waliigaltee tajaajilaa dabalatee yeroo dabalataa seeraan barbaachisuuf kuufama. Yeroo waliigalteen xumuramu, daataan guyyaa 90 keessatti nagaan haqama, yoo dirqama seeraa kuusaa jiraate malee.",
    h5: "5. Mirga Keessan",
    p5: "Manneen barnootaa fi dhuunfaan odeeffannoo dhuunfaa isaaniitti arguu, sirreessuu, yookaan haquu gaafachuu danda'u; bulchaa mana barumsaa isaaniin yookaan Ofisera Daataa Eeguu keenyaan dpo@zenova.edu irra quunnamuun.",
    h6: "6. Quunnamtii",
    p6: "Gaaffii dhuunfaa ilaallatuuf: privacy@zenova.edu",
  },
  ti: {
    title: "ፖሊሲ ብሕትዊነት",
    lastUpdated: "ኣብ መወዳእታ ዝተሓደሰ፦",
    updatedDate: "ሰነ 2026",
    h1: "1. እንእንስቦ ሓበሬታ",
    p1: "ZENOVA መድረኽ ኣመሓዳሪ ቤት ትምህርቲ ንምዕዳመል ኣድላዪ ዝኾነ ብሕታዊ ሓበሬታ ይእንስብ፤ እንሆ መዝገብ ተማሃሮ፣ ሓበሬታ ሰራሕተኛታት፣ ዝርዝር ርክብ ወለዲን ሓበሬታ ኣፈጻጽማ ትምህርቲን። ኹሉ ሓበሬታ ብቐጥታ ብፍቑዳት ኣስተዳዳሪታት ቤት ትምህርቲ ይርከብ።",
    h2: "2. ሓበሬታ ብኸመይ ንጥቀመሉ",
    p2: "ሓበሬታ ንኣገልግሎት መድረኽ ZENOVA ንምቕራብን ንምምሕያሽን ጥራይ ይጥቀም፦ ክትትል ምህላው፣ ምዕቃብ መዝገብ ትምህርቲ፣ ምምሕዳር ፋይናንስ፣ ርክብ ብመንጎ ባለድርሻታትን ጸብጻብ ምኽባር ሕጋዊ መስፈርትን።",
    h3: "3. ድሕነት ሓበሬታ",
    p3: "ኣብ ምኽዛንን ኣብ መገዲን ዝግበር ምስጢራዊ፣ ብሚና ዝተመርኮሰ ቁጽጽር ምድራሽን ቀጻሊ ክትትልን ኣካቲትካ ብደረጃ SOC 2 ዝኾነ ቁጽጽራት ድሕነት ንተግብር። ሓበሬታ ኣብ ISO 27001 ዝተረጋገጹ ማእከላት ሓበሬታ ይኽዘን።",
    h4: "4. ምዕቃብ ሓበሬታ",
    p4: "ሓበሬታ ቤት ትምህርቲ ንዘመን ውሕስነት ኣገልግሎት ከምኡውን ብሕጊ ዝተፈቕደ ተወሳኺ እዋን ይዕቀብ። ውሕስነት ኣገልግሎት ምስ ተወድአ ሓበሬታ ብድሕነት ኣብ 90 መዓልቲ ይስረዝ፣ ሕጋዊ ግዴታ ምዕቃብ እንተሃለወ ካብዚ ካልእ።",
    h5: "5. መሰላትካ",
    p5: "ኣብያተ ትምህርቲን ውልቀ ሰባትን ብሕታዊ ሓበሬታኦም ክረኽቡ፣ ከዐርዩ ወይ ከስርዙ ብዘወረዶም ኣስተዳዳሪ ቤት ትምህርቶም ወይ ብኦፊሰር ሓለውቲ ሓበሬታና ብ dpo@zenova.edu ተወኪሶም ክሓቱ ይኽእሉ።",
    h6: "6. ርክብ",
    p6: "ብሕትዊነት ንዝምልከቱ ሕቶታት፦ privacy@zenova.edu",
  },
}

export default function PrivacyPage() {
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
