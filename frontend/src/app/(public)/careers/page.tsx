"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Careers",
    p1: "Join us in building the future of school management. ZENOVA is always looking for talented engineers, designers, and education specialists.",
    p2: "We are a remote-first team spanning multiple time zones, committed to creating technology that makes a real difference in education.",
    p3: "Open positions are listed here as they become available. Check back soon or reach out to careers@zenova.edu.",
  },
  am: {
    title: "የሥራ ዕድሎች",
    p1: "የትምህርት ቤት አስተዳደር የወደፊት ጉዞን በመገንባት ከእኛ ጋር ይተባበሩ። ZENOVA ሁልጊዜ ችሎታ ያላቸውን መሃንዲሶች፣ ንድፍ አውጪዎችና የትምህርት ባለሙያዎች ይፈልጋል።",
    p2: "እኛ በተለያዩ የሰዓት ክልሎች የተበታተነ ከቤት የሚሠራ ቡድን ነን፤ በትምህርት ላይ እውነተኛ ለውጥ የሚያመጣ ቴክኖሎጂ ለመፍጠር ቁርጠኞች ነን።",
    p3: "ክፍት የሥራ መደቦች ሲገኙ እዚህ ይዘረዘራሉ። በቅርቡ እንደገና ይመልከቱ ወይም በ careers@zenova.edu ያግኙን።",
  },
  om: {
    title: "Carraa Hojii",
    p1: "Nagaa fuulduraa bulchiinsa mana barumsaa ijaaruutti nu waliin hojjetaa. ZENOVA injiniiroota, dizaayinaroota fi ogeeyyii barnootaa dandeettii qabaniif yeroo hunda barbaada.",
    p2: "Nuti garee mana irraa hojjetu, naannoo sa'aatii adda addaa keessa jiru, teeknooloojii barnoota keessatti jijjiirama dhugaa fidu uumuuf of kenne.",
    p3: "Carraawwan hojii banaa yeroo argaman asitti tarreeffamu. Dhiyootti irra deebi'ii ilaalaa yookaan careers@zenova.edu irratti nu quunnamaa.",
  },
  ti: {
    title: "ዕድላት ስራሕ",
    p1: "ኣብ ምህናጽ መጻኢ ኣመሓዳሪ ቤት ትምህርቲ ምሳና ተሳተፉ። ZENOVA ኹሉ ግዜ ተዋህድቲ መሃንዲሳት፣ ዲዛይነራትን ባለሙያት ትምህርትን ትደሊ ኣላ።",
    p2: "ንሕና ብዙሓት ዞባታት ሰዓት ዝሽፍን ቅድሚ ኹሉ ካብ ርሒቕ ዝሰርሕ ጋንታ ኢና። ኣብ ትምህርቲ ናይ ሓቂ ለውጢ ዝምጥዕ ቴክኖሎጂ ንምፍጣር ተቀዲምና ኢና።",
    p3: "ክፉታት ዕድላት ስራሕ ምስ ተረኸቡ ኣብዚ ይዝርዝሩ። ቀልጢፍካ ተመለስ ወይ ናብ careers@zenova.edu ተወከስ።",
  },
}

export default function CareersPage() {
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
