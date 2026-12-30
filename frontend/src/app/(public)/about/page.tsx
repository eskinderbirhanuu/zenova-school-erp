"use client"

import { StaticPageLayout } from "@/components/public/static-page-layout"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "About ZENOVA",
    p1: "ZENOVA is the AI-native operating system for modern schools — one connected platform for administration, teachers, students, and parents.",
    p2: "Founded to replace fragmented school management tools, ZENOVA delivers a unified record of truth across attendance, academics, finance, transport, health, and communications.",
    p3: "Trusted by 1,200+ schools across 14 countries, we help educational institutions reduce administrative overhead and focus on what matters: student outcomes.",
  },
  am: {
    title: "ስለ ZENOVA",
    p1: "ZENOVA ለዘመናዊ ትምህርት ቤቶች የተዘጋጀ በAI የተጎለበተ ኦፐሬቲንግ ሲስተም ነው — ለአስተዳደር፣ ለመምህራን፣ ለተማሪዎችና ለወላጆች አንድ የተገናኘ መድረክ።",
    p2: "የተበታተኑ የትምህርት ቤት አስተዳደር መሣሪያዎችን ለመተካት የተመሠረተው ZENOVA በመገኘት፣ በትምህርት፣ በፋይናንስ፣ በትራንስፖርት፣ በጤና እና በግንኙነት ዘርፎች አንድ ወጥ የእውነት መረጃ ያቀርባል።",
    p3: "በ14 አገራት 1,200+ ትምህርት ቤቶች የሚተማመኑበት እኛ ተቋማት የአስተዳደር ሸክማቸውን እንዲቀንሱና ትኩረታቸውን በዋናው ነገር — በተማሪዎች ውጤት — እንዲያደርጉ እንረዳቸዋለን።",
  },
  om: {
    title: "Waa'ee ZENOVA",
    p1: "ZENOVA sirna hojii AI-tti hundeeffame kan manneen barnootaa ammayyaa ti — waltajjii walitti hidhame kan bulchiinsa, barsiisota, barattootaa fi maatii.",
    p2: "ZENOVA meeshaalee bulchiinsa mana barumsaa adda addaa bakka buusuuf kan hundeeffame, argannaa, barnoota, faayinaansii, geejjiba, fayyaa fi qunnamtii keessatti galmee dhugaa walitti hame dhiyeessa.",
    p3: "Manneen barnootaa 1,200+ biyoottan 14 keessatti nu amanan; dhaabbilee barnootaa ba'ii bulchiinsaa hir'isuu fi xiyyeeffannoo isaanii waan guddaa irratti — bu'aa barattootaa — kaa'uu akka danda'aniif ni gargaarra.",
  },
  ti: {
    title: "ብዛዕባ ZENOVA",
    p1: "ZENOVA ንዘመናዊ ቤታት ትምህርቲ ዝተፈጥረ ብAI ዝተሓገዘ ኦፐሬቲንግ ሲስተም እዩ — ንኣስተዳደር፣ ንመምህራን፣ ንተምሃሮን ንወላዲያትን ዝተኣሳሰረ ሓደ መድረኽ።",
    p2: "ንዝተበተኑ መሳርሒታት ኣስተዳደር ቤት ትምህርቲ ንምትካእ ዝተመስረተ ZENOVA ኣብ ተሳትፎ፣ ትምህርቲ፣ ፋይናንስ፣ ትራንስፖርት፣ ጥዕናን ርክብን ሓደ ዝተወሃሃደ ሓቀኛ መዝገብ ይህብ።",
    p3: "ብ1,200+ ቤታት ትምህርቲ ኣብ 14 ሃገራት ዝተኣመነ፣ ንትካላት ትምህርቲ ጾር ኣስተዳደር ንምንካይን ኣብቲ ወሳኒ ዝዀነ ነገር — ውጽኢት ተምሃሮ — ንምትኳርን ንሕግዞም ኢና።",
  },
}

export default function AboutPage() {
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
