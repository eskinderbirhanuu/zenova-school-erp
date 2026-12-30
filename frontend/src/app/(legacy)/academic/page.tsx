"use client"

import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useClasses } from "@/hooks/queries"
import { BookOpen, Users, Grid, Clock } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Academic",
    classes: "Classes",
    sections: "Sections",
    subjects: "Subjects",
    timetable: "Timetable",
    name: "Name",
    code: "Code",
    actions: "Actions",
    view: "View",
    noClasses: "No classes yet",
  },
  am: {
    heading: "ትምህርታዊ",
    classes: "ክፍሎች",
    sections: "ክፍልፍሎች",
    subjects: "ትምህርት አይነቶች",
    timetable: "የጊዜ ሰሌዳ",
    name: "ስም",
    code: "ኮድ",
    actions: "ተግባራት",
    view: "ተመልከት",
    noClasses: "እስካሁን ክፍሎች የሉም",
  },
  om: {
    heading: "Barnoota",
    classes: "Kutaalee",
    sections: "Kutaalee Xiqqaa",
    subjects: "Barnootawwan",
    timetable: "Sagantaa Yeroo",
    name: "Maqaa",
    code: "Koodii",
    actions: "Gochaalee",
    view: "Ilaali",
    noClasses: "Ammaaf kutaalee hin jiran",
  },
  ti: {
    heading: "ትምህርታዊ",
    classes: "ክፍልታት",
    sections: "ክፍልታት ንኣሽቱ",
    subjects: "ትምህርታት",
    timetable: "መደብ ግዜ",
    name: "ስም",
    code: "ኮድ",
    actions: "ተግባራት",
    view: "ርአ",
    noClasses: "ክሳብ ሕጂ ክፍልታት የለዉን",
  },
}

export default function AcademicPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: classes } = useClasses()

  const cards = [
    { title: t.classes, value: classes?.length ?? 0, icon: BookOpen, href: "/academic/classes", color: "text-blue-600" },
    { title: t.sections, value: "—", icon: Grid, href: "/academic/sections", color: "text-purple-600" },
    { title: t.subjects, value: "—", icon: Users, href: "/academic/subjects", color: "text-green-600" },
    { title: t.timetable, value: "—", icon: Clock, href: "/academic/timetable", color: "text-orange-600" },
  ]

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.heading}</h1>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((c: any) => (
          <Link key={c.href} href={c.href}>
            <Card className="cursor-pointer transition-colors hover:bg-accent">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">{c.title}</CardTitle>
                <c.icon className={`h-4 w-4 ${c.color}`} />
              </CardHeader>
              <CardContent><div className="text-2xl font-bold">{c.value}</div></CardContent>
            </Card>
          </Link>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>{t.classes}</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="pb-3 font-medium">{t.name}</th>
                <th className="pb-3 font-medium">{t.code}</th>
                <th className="pb-3 font-medium">{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {(classes || []).map((cls: any) => (
                <tr key={cls.id} className="border-b last:border-0">
                  <td className="py-3">{cls.name}</td>
                  <td className="py-3 text-muted-foreground">{cls.code}</td>
                  <td className="py-3"><Link href={`/academic/classes?id=${cls.id}`} className="text-primary hover:underline">{t.view}</Link></td>
                </tr>
              ))}
              {(classes || []).length === 0 && <tr><td colSpan={3} className="py-6 text-center text-muted-foreground">{t.noClasses}</td></tr>}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
