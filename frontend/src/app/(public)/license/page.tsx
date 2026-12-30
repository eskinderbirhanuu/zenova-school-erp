"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "License",
    p1: "ZENOVA is proprietary software. Use of the ZENOVA platform is governed by a separate license agreement between your institution and ZENOVA Inc.",
    p2: "Unauthorized copying, modification, distribution, or reverse engineering of the ZENOVA software is prohibited. All rights reserved.",
    p3: "For license inquiries, contact licensing@zenova.edu.",
  },
  am: {
    title: "ፈቃድ",
    p1: "ZENOVA የባለቤትነት ሶፍትዌር ነው። የZENOVA መድረክ አጠቃቀም በተቋምዎና በZENOVA Inc. መካከል በተደረገ ልዩ የፈቃድ ስምምነት ይመራል።",
    p2: "ያልተፈቀደ የZENOVA ሶፍትዌር ኮፒ ማድረግ፣ ማሻሻል፣ ማሰራጨት ወይም ተገላቢጦሽ ምህንድስና የተከለከለ ነው። መብቱ በህግ የተጠበቀ ነው።",
    p3: "ስለ ፈቃድ ጥያቄዎች በ licensing@zenova.edu ያግኙን።",
  },
  om: {
    title: "Eeyyama",
    p1: "ZENOVA sooftiweerii dhaloota dhuunfaa ti. Itti fayyadama waltajjii ZENOVA waliigaltee eeyyamaa addaa dhaabbata keessanii fi ZENOVA Inc. gidduutti ta'e ni bulcha.",
    p2: "Sooftiweerii ZENOVA waraabbii, jijjiirraa, raabsuu yookaan injineeringii garagalchaa bilisa malee raawwachuun dhorkaadha. Mirgi hundi seeraan eegameera.",
    p3: "Gaaffii eeyyamaaf licensing@zenova.edu irratti nu quunnamaa.",
  },
  ti: {
    title: "ፈቕደት",
    p1: "ZENOVA ናይ ባለቤትነት ሶፍትዌር እዩ። ኣጠቓቕማ መድረኽ ZENOVA በቲ ትካልካን ZENOVA Inc. መንጎኦም ዘሎ በበይኑ ውሕስነት ፈቕደት ይመሓደር።",
    p2: "ብዘይፍቕዲ ኮፒ ምግባር፣ ምምሕያሽ፣ ምስራጽ ወይ ተገላቢጦሽ ምህንድስና ናይ ZENOVA ሶፍትዌር ክግበር ኣይፍቀድን። ኹሉ መሰላት ዝተሓለዉ እዮም።",
    p3: "ሕቶታት ፈቕደት ንገብር ናብ licensing@zenova.edu ተወከስ።",
  },
}

export default function LicensePage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <StaticPageLayout title={t.title}>
      <p>{t.p1}</p>
      <p>{t.p2}</p>
      <p>{t.p3}</p>
    </StaticPageLayout>
  )
}
