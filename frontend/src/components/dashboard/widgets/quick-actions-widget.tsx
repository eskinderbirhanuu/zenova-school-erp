"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { FadeInUp } from "@/components/3d/micro-animations"
import { School, UserPlus, GitBranch, Calendar, TrendingUp, ArrowRight } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import Link from "next/link"
import { pick, useLang } from "@/lib/i18n"
import type { WidgetProps } from "../types"

interface QuickActionLink {
  href: string
  label: string
  icon: LucideIcon
}

interface QuickActionsWidgetProps extends WidgetProps {
  links?: QuickActionLink[]
  title?: string
  description?: string
  icon?: LucideIcon
}

const COPY = {
  en: {
    title: "Quick Actions",
    description: "Frequently used management tasks",
    addDirector: "Add Director",
    newBranch: "New Branch",
    manageYears: "Manage Academic Years",
    viewReports: "View Reports",
  },
  am: {
    title: "ፈጣን እርምጃዎች",
    description: "በተደጋጋሚ የሚያገለግሉ የአስተዳደር ተግባራት",
    addDirector: "ዳይሬክተር ጨምር",
    newBranch: "አዲስ ቅርንጫፍ",
    manageYears: "የትምህርት ዓመታትን ያስተዳድሩ",
    viewReports: "ሪፖርቶችን ተመልከት",
  },
  om: {
    title: "Sochii Saffisaa",
    description: "Hojiiwwan bulchiinsaa irra deddeebiin itti fayyadaman",
    addDirector: "Daayrektara Dabaluu",
    newBranch: "Damee Haaraa",
    manageYears: "Waggaa Barnootaa Bulchuu",
    viewReports: "Gabaasawwan Ilaaluu",
  },
  ti: {
    title: "ቅልጡፍ ተግባራት",
    description: "ብዙሕ ግዜ ዝውዕሉ ናይ ኣስተዳደር ተግባራት",
    addDirector: "ዳይሬክተር ወስኽ",
    newBranch: "ሓድሽ ጨንፈር",
    manageYears: "ዓመታት ትምህርቲ ኣስተዳድር",
    viewReports: "ሪፖርታት ተዕዘብ",
  },
}

export default function QuickActionsWidget({ links, title, description, icon: TitleIcon = School }: QuickActionsWidgetProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const defaultLinks: QuickActionLink[] = [
    { href: "/admin/directors/new", label: t.addDirector, icon: UserPlus },
    { href: "/admin/branches/new", label: t.newBranch, icon: GitBranch },
    { href: "/admin/academic-years", label: t.manageYears, icon: Calendar },
    { href: "/admin/reports", label: t.viewReports, icon: TrendingUp },
  ]
  const resolvedLinks = links ?? defaultLinks
  return (
    <FadeInUp delay={0.6}>
      <Card shadow="default">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TitleIcon className="h-4 w-4 text-primary" /> {title ?? t.title}
          </CardTitle>
          <CardDescription>{description ?? t.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3">
            {resolvedLinks.map((link) => (
              <Link key={link.href} href={link.href}>
                <Button variant="outline" className="w-full justify-between h-10">
                  <span className="flex items-center gap-2"><link.icon className="h-4 w-4" /> {link.label}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </Button>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
