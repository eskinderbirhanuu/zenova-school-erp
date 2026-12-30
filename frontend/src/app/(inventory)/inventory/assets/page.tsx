"use client"

import { useState } from "react"
import { StatusBadge } from "@/components/ui/status-badge"
import { GenericListPage } from "@/components/ui/generic-list-page"
import { useInventoryAssets } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Assets", description: "Track school assets and equipment",
    asset: "Asset", category: "Category", value: "Value", location: "Location", status: "Status",
    searchPlaceholder: "Search assets...", empty: "No assets found",
  },
  am: {
    title: "ንብረቶች", description: "የትምህርት ቤት ንብረቶችንና መሳሪያዎችን ይከታተሉ",
    asset: "ንብረት", category: "ምድብ", value: "ዋጋ", location: "ቦታ", status: "ሁኔታ",
    searchPlaceholder: "ንብረቶችን ፈልግ...", empty: "ንብረቶች አልተገኙም",
  },
  om: {
    title: "Qabeenya", description: "Qabeenya fi meeshaa mana barumsaa hordofi",
    asset: "Qabeenya", category: "Ramaddii", value: "Gatii", location: "Bakka", status: "Haala",
    searchPlaceholder: "Qabeenya barbaadi...", empty: "Qabeenyi hin argamne",
  },
  ti: {
    title: "ንብረታት", description: "ንብረታትን መሳርሒታት ቤት ትምህርቲ ተኸታተል",
    asset: "ንብረት", category: "ምድብ", value: "ዋጋ", location: "ቦታ", status: "ኩነታት",
    searchPlaceholder: "ንብረታት ድለ...", empty: "ንብረታት ኣይተረኽቡን",
  },
}

export default function InventoryAssetsPage() {
  const [search, setSearch] = useState("")
  const { data: assets, isLoading } = useInventoryAssets({ limit: 200 })
  const [lang] = useLang()
  const t = pick(COPY, lang)

  const filtered = (assets || []).filter((a: any) => !search || a.name?.toLowerCase().includes(search.toLowerCase()) || a.category?.toLowerCase().includes(search.toLowerCase()))

  return (
    <GenericListPage
      title={t.title} description={t.description}
      columns={[
        { key: "name", header: t.asset, render: (a) => <span className="font-medium">{a.name}</span> },
        { key: "category", header: t.category, render: (a) => <span>{a.category || "—"}</span> },
        { key: "value", header: t.value, render: (a: any) => <span className="font-mono">{formatCurrency(a.value)}</span> },
        { key: "location", header: t.location, render: (a: any) => <span className="text-muted-foreground">{a.location || "—"}</span> },
        { key: "status", header: t.status, render: (a: any) => <StatusBadge status={a.status || "active"} /> },
      ]}
      data={filtered} keyExtractor={(a) => a.id}
      loading={isLoading} searchPlaceholder={t.searchPlaceholder} onSearch={setSearch}
      emptyTitle={t.empty}
    />
  )
}
