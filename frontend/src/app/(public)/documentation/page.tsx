"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Documentation",
    p1: "Comprehensive guides, API references, and integration tutorials for the ZENOVA platform will be available here.",
    p2: "Topics include: installation and setup, module configuration, API authentication, webhook integration, and custom reporting.",
    p3: "For immediate assistance, visit the Help center or contact support.",
  },
  am: {
    title: "ሰነዶች",
    p1: "ለZENOVA መድረክ አጠቃላይ መመሪያዎች፣ የAPI ማጣቀሻዎችና የውህደት ትምህርቶች እዚህ ይቀርባሉ።",
    p2: "ርዕሶቹ የሚያካትቱት፡ መጫንና ማዋቀር፣ የሞጁል ውቅር፣ የAPI ማረጋገጫ፣ የዌብሁክ ውህደትና ብጁ ሪፖርት ናቸው።",
    p3: "ለፈጣን ድጋፍ የእገዛ ማዕከልን ይጎብኙ ወይም ድጋፍን ያግኙ።",
  },
  om: {
    title: "Dokumenteeshinii",
    p1: "Qajeelfamoota guutuu, wabii API fi barnoota walitti makinsaaf waltajjii ZENOVA asitti ni argamu.",
    p2: "Mata-dureewwan: kaa'insaa fi qindaa'ina, qindaa'ina mojuulii, mirkaneessa API, walitti makinsa webhook fi gabaasa addaa.",
    p3: "Gargaarsa hatattamaaf Giddu-gala Gargaarsaa daawadhaa yookaan deeggarsa qunnamaa.",
  },
  ti: {
    title: "ሰነዳት",
    p1: "ንመድረኽ ZENOVA ግምባር መምርሒታት፣ መጠቃለሊ APIን ኣስተምህሮ ውህደትን ኣብዚ ክርከቡ እዮም።",
    p2: "ኣርእስቲታቱ፦ ተኺሉ ምድላውን ምትካልን፣ ቅንብር ሞዱል፣ ምርግጋጽ API፣ ውህደት webhookን ብጁ ሪፖርትን።",
    p3: "ንቅልጡፍ ሓገዝ ማእከል ሓገዝ ተቐበል ወይ ምስ ደገፍ ተወከስ።",
  },
}

export default function DocumentationPage() {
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
