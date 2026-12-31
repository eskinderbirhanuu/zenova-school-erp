"use client"

import { PageHeader } from "@/components/ui/page-header"
import DashboardShell from "@/components/dashboard/dashboard-shell"
import { ChatPanel } from "@/components/chat/chat-panel"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Messages",
    description: "Conversations with your children's teachers and the school office.",
  },
  am: {
    title: "መልእክቶች",
    description: "ከልጆችዎ መምህራን እና ከትምህርት ቤቱ ጽ/ቤት ጋር ውይይት።",
  },
  om: {
    title: "Ergaawwan",
    description: "Marii barsiisota ijoollee keetii fi waajjira mana barumsaatiin.",
  },
} as const

export default function ParentChatPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <DashboardShell
      header={<PageHeader title={t.title} description={t.description} />}
      widgets={[<ChatPanel key="chat" />]}
    />
  )
}
