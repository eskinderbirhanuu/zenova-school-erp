"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Press",
    inquiry: "For media inquiries, press kit access, and interview requests, contact press@zenova.edu.",
    featured: "ZENOVA has been featured in education technology publications for its innovative approach to AI-driven school administration and real-time analytics.",
    kit: "Download our press kit including logos, screenshots, and brand guidelines.",
  },
  am: {
    title: "ፕሬስ",
    inquiry: "ለሚዲያ ጥያቄዎች፣ የፕሬስ ኪት ተደራሽነት እና የቃለ መጠይቅ ጥያቄዎች በpress@zenova.edu ያገኙን።",
    featured: "ZENOVA በኤአይ የሚመራ የትምህርት ቤት አስተዳደር እና የእውነተኛ ጊዜ ትንተና አዲስ አቀራረቡ በትምህርት ቴክኖሎጂ ህትመቶች ላይ ተለይቷል።",
    kit: "ሎጎዎችን፣ ስክሪንሾቶችን እና የብራንድ መመሪያዎችን የያዘውን የፕሬስ ኪታችንን ያውርዱ።",
  },
  om: {
    title: "Gaazexeessaa",
    inquiry: "Gaaffii miidiyaa, qaama press kit argachuu fi gaaffii af-gaaffiif press@zenova.edu irratti nu qunnamaa.",
    featured: "ZENOVA bulchiinsa manaa barnootaa AI fi xiinxala yeroo dhugaatiin amaloota haaraa isaatiin maxxansiwwan teeknoolojii barnootaatti mul'ateera.",
    kit: "Press kit keenya kan loogoo, fakkii screenii fi qajeelfama brand qabate buufadhaa.",
  },
  ti: {
    title: "ፕረስ",
    inquiry: "ሕቶታት መድረኽ ዜና፣ ናይ ፕረስ ኪት ምድራሽን ሕቶታት ቃለ መሕትትን ንዝምልከቱ ናብ press@zenova.edu ተወከስ።",
    featured: "ZENOVA ብዘይተረኽበ ኣቀራርባ ኣብ ኣመሓዳሪ ቤት ትምህርቲ ብAI ዝምራሕን ብናይ ሰዓቱ ትንተናን ኣብ ሕታማት ቴክኖሎጂ ትምህርቲ ተጠቒሱ እዩ።",
    kit: "ናይ ፕረስ ኪትና ሎጎታት፣ ስክሪንሾትን መምርሒታት ብራንድን ዝሓዘ ኣውርድ።",
  },
}

export default function PressPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <StaticPageLayout title={t.title}>
      <p>{t.inquiry}</p>
      <p>{t.featured}</p>
      <p>{t.kit}</p>
    </StaticPageLayout>
  )
}
