"use client"

import { useRouter } from "next/navigation"
import { useParentDashboard } from "@/hooks/queries"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "My Children", description: "View your children's academic information",
    id: "ID", name: "Name", class: "Class", relationship: "Relationship", attendance: "Attendance",
    loadError: "Could not load your children. If this persists, contact the school office.",
    emptyTitle: "No children linked to your account",
    emptyDescription: "Your account is not yet linked to a student. Please contact the school registrar to be connected.",
  },
  am: {
    title: "ልጆቼ", description: "የልጆችዎን የትምህርት መረጃ ይመልከቱ",
    id: "መለያ", name: "ስም", class: "ክፍል", relationship: "ዝምድና", attendance: "መገኘት",
    loadError: "ልጆችዎን መጫን አልተቻለም። ችግሩ ከቀጠለ የትምህርት ቤቱን ጽሕፈት ቤት ያግኙ።",
    emptyTitle: "ከመለያዎ ጋር የተገናኘ ልጅ የለም",
    emptyDescription: "መለያዎ እስካሁን ከተማሪ ጋር አልተገናኘም። እንዲገናኙ የትምህርት ቤቱን ሬጅስትራር ያግኙ።",
  },
  om: {
    title: "Ijoollee Koo", description: "Odeeffannoo barnootaa ijoollee kee ilaali",
    id: "ID", name: "Maqaa", class: "Kutaa", relationship: "Hariiroo", attendance: "Argannaa",
    loadError: "Ijoollee kee fe'uu hin dandeenye. Yoo kun itti fufe, waajjira mana barumsaa quunnami.",
    emptyTitle: "Ijoollee herrega keetti hidhaman hin jiru",
    emptyDescription: "Herregni kee ammaaf barataa waliin hin hidhamne. Hidhamuuf galmeessaa mana barumsaa quunnami.",
  },
  ti: {
    title: "ውሉደይ", description: "ናይ ውሉዳትካ ትምህርታዊ ሓበሬታ ርአ",
    id: "መለለዪ", name: "ስም", class: "ክፍሊ", relationship: "ዝምድና", attendance: "ተሓዝኦ",
    loadError: "ውሉዳትካ ክጽዕኑ ኣይተኻእለን። እዚ እንተቀጸለ ናይ ቤት ትምህርቲ ጽሕፈት ቤት ተወከስ።",
    emptyTitle: "ናብ ሕሳብካ ዝተኸልከሉ ውሉዳት የለዉን",
    emptyDescription: "ሕሳብካ ክሳብ ሕጂ ምስ ተምሃራይ ኣይተኸልከለን። ንኽትኸልከል ናይ ቤት ትምህርቲ ሬጅስትራር ተወከስ።",
  },
}

interface PortalChild {
  id: string
  full_name: string
  student_id: string
  class_name: string
  relationship: string
  attendance_pct: number
  fees?: { status: string; amount: string; paid: string; due: string | null }[]
  grades?: { subject: string; score: number | null; grade?: string }[]
}

export default function ParentChildrenPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isLoading, error, refetch } = useParentDashboard()
  const router = useRouter()

  const children = ((data?.children ?? []) as PortalChild[])

  return (
    <GenericListPage
      title={t.title}
      description={t.description}
      columns={[
        { key: "id", header: t.id, render: (c) => <span className="font-mono text-xs text-muted-foreground">{c.student_id}</span> },
        { key: "name", header: t.name, render: (c) => <span className="font-medium">{c.full_name}</span> },
        { key: "class", header: t.class, render: (c) => <span className="text-muted-foreground">{c.class_name || "—"}</span> },
        { key: "relationship", header: t.relationship, render: (c) => <span className="text-muted-foreground">{c.relationship || "—"}</span> },
        {
          key: "attendance", header: t.attendance,
          render: (c) => <span className="font-medium tabular-nums">{c.attendance_pct != null ? `${c.attendance_pct}%` : "—"}</span>,
        },
      ]}
      data={children}
      keyExtractor={(c) => c.id}
      loading={isLoading}
      error={error ? t.loadError : undefined}
      onRetry={() => refetch()}
      onRowClick={(child) => router.push(`/parent/children/${child.id}`)}
      emptyTitle={t.emptyTitle}
      emptyDescription={t.emptyDescription}
    />
  )
}
