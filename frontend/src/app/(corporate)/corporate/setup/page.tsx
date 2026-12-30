"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { Button } from "@/components/ui/button"
import { Building, Users, Palette, Printer, ArrowRight, CheckCircle2 } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    pageTitle: "Corporate Setup Wizard",
    pageDescription: "Configure your corporate account — departments, employees, and card access",
    departmentsTitle: "Create Departments",
    departmentsDesc: "Set up your organizational structure",
    employeesTitle: "Add Employees",
    employeesDesc: "Register your corporate employees",
    designTitle: "Design Cards",
    designDesc: "Customize NFC card appearance",
    printTitle: "Print Cards",
    printDesc: "Generate and print employee cards",
    getStarted: "Get Started",
    quickTips: "Quick Tips",
    tip1: "• Departments help organize employees by function (e.g. Finance, HR, Operations)",
    tip2: "• Each employee needs a department before a card can be issued",
    tip3: "• Card designs support your school logo, colors, and layout preferences",
    tip4: "• Printed cards use NFC technology for secure access control",
  },
  am: {
    pageTitle: "የኮርፖሬት ማዋቀሪያ መመሪያ",
    pageDescription: "የኮርፖሬት መለያዎን ያዋቅሩ — ክፍሎች፣ ሰራተኞች እና የካርድ መዳረሻ",
    departmentsTitle: "ክፍሎችን ፍጠር",
    departmentsDesc: "የድርጅትዎን አወቃቀር ያዋቅሩ",
    employeesTitle: "ሰራተኞች አክል",
    employeesDesc: "የኮርፖሬት ሰራተኞችዎን ይመዝግቡ",
    designTitle: "ካርዶችን ዲዛይን አድርግ",
    designDesc: "የNFC ካርድ ገጽታን ያብጁ",
    printTitle: "ካርዶችን አትም",
    printDesc: "የሰራተኛ ካርዶችን ፍጠርና አትም",
    getStarted: "ጀምር",
    quickTips: "ፈጣን ምክሮች",
    tip1: "• ክፍሎች ሰራተኞችን በተግባር ለማደራጀት ይረዳሉ (ለምሳሌ ፋይናንስ፣ HR፣ ኦፕሬሽንስ)",
    tip2: "• ካርድ ከመሰጠቱ በፊት እያንዳንዱ ሰራተኛ ክፍል ያስፈልጋል",
    tip3: "• የካርድ ንድፎች የትምህርት ቤትዎን አርማ፣ ቀለሞች እና የአቀማመጥ ምርጫዎች ይደግፋሉ",
    tip4: "• የታተሙ ካርዶች ለአስተማማኝ የመዳረሻ ቁጥጥር የNFC ቴክኖሎጂን ይጠቀማሉ",
  },
  om: {
    pageTitle: "Wizaardii Qindaa'ina Korporeetii",
    pageDescription: "Herrega korporeetii keessan qindeessaa — kutaa, hojjettoota fi arganna kaardii",
    departmentsTitle: "Kutaa Uumi",
    departmentsDesc: "Caasaa dhaabbata keessan qindeessaa",
    employeesTitle: "Hojjettoota Dabali",
    employeesDesc: "Hojjettoota korporeetii keessan galmeessaa",
    designTitle: "Kaardii Dizaayinii Godhi",
    designDesc: "Bifaa kaardii NFC keessan jijjiiraa",
    printTitle: "Kaardii Maxxansi",
    printDesc: "Kaardii hojjettootaa uumiitii maxxansaa",
    getStarted: "Jalqabi",
    quickTips: "Gorsa Saffisaa",
    tip1: "• Kutaa hojjettoota akkaataa hojii tiin qindeessuu keessan gargaaru (fkn Faayinaansii, HR, Oopereeshinii)",
    tip2: "• Kaardii kennuu dura hojjetaan hundi kutaa qabaachuu qaba",
    tip3: "• Dizaayinii kaardii asxaa mana barumsaa keessan, halluu fi filannoo teessuma ni deeggara",
    tip4: "• Kaardiiwwan maxxanfaman to'annoo argannaa nagaa dhaaf teeknooloojii NFC fayyadamu",
  },
  ti: {
    pageTitle: "ዊዛርድ ማዋቀሪ ኮርፖሬት",
    pageDescription: "ሕሳብካ ኮርፖሬት ኣዋቅር — ክፍልታት፣ ሰራሕተኛታት ከምኡውን መእተዊ ካርድ",
    departmentsTitle: "ክፍልታት ፍጠር",
    departmentsDesc: "ቅርጺ ትካልካ ኣዋቅር",
    employeesTitle: "ሰራሕተኛታት ወስኽ",
    employeesDesc: "ሰራሕተኛታት ኮርፖሬትካ መዝግብ",
    designTitle: "ካርዳት ንድፍ ግበር",
    designDesc: "ትርኢት ካርድ NFC ብዓርምካ ግበር",
    printTitle: "ካርዳት ሕተም",
    printDesc: "ካርዳት ሰራሕተኛታት ፍጠር እሞ ሕተም",
    getStarted: "ጀምር",
    quickTips: "ቕልጡፋት ምኽሪታት",
    tip1: "• ክፍልታት ሰራሕተኛታት ብዓይነት ስራሕ ንምውዳብ ይሕግዙ (ንኣብነት ፋይናንስ፣ HR፣ ኦፕሬሽንስ)",
    tip2: "• ካርድ ከይውሃብ ቅድሚኡ ነፍሲ ወከፍ ሰራሕተኛ ክፍል ኣለዎ ክኸውን ኣለዎ",
    tip3: "• ንድፊ ካርድ ሎጎ ቤት ትምህርትኻ፣ ሕብርታትን ምርጫታት ኣቀማምጣን ይድግፍ",
    tip4: "• ዝተሓትሙ ካርዳት ንውሑስ ቁጽጽር መእተዊ ቴክኖሎጂ NFC ይጥቀሙ",
  },
}

export default function CorporateSetupPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const setupSteps = [
    { title: t.departmentsTitle, description: t.departmentsDesc, href: "/corporate/departments/new", icon: Building },
    { title: t.employeesTitle, description: t.employeesDesc, href: "/corporate/employees/new", icon: Users },
    { title: t.designTitle, description: t.designDesc, href: "/corporate/card-design", icon: Palette },
    { title: t.printTitle, description: t.printDesc, href: "/corporate/card-printing", icon: Printer },
  ]

  return (
    <div className="space-y-8 animate-fade-in">
      <PageHeader
        title={t.pageTitle}
        description={t.pageDescription}
      />
      <div className="grid gap-6 md:grid-cols-2">
        {setupSteps.map((step, i) => (
          <Card key={step.href}>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {i + 1}
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <step.icon className="h-5 w-5 text-primary" />
                </div>
              </div>
              <CardTitle className="mt-4 text-lg">{step.title}</CardTitle>
              <p className="text-sm text-muted-foreground">{step.description}</p>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" className="w-full gap-2">
                <Link href={step.href}>
                  {t.getStarted}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            <CardTitle className="text-base">{t.quickTips}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>{t.tip1}</p>
          <p>{t.tip2}</p>
          <p>{t.tip3}</p>
          <p>{t.tip4}</p>
        </CardContent>
      </Card>
    </div>
  )
}
