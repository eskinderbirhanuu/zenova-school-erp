"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader } from "@/components/ui/page-header"
import { useNfcScanLogs } from "@/hooks/queries"
import { Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "NFC Scan Logs",
    description: "Audit trail of all NFC card scans",
    history: "Scan History",
    cardUid: "Card UID",
    type: "Type",
    reference: "Reference",
    scanType: "Scan Type",
    location: "Location",
    scannedAt: "Scanned At",
    noLogs: "No scan logs",
  },
  am: {
    title: "የNFC ስካን ምዝገባዎች",
    description: "የሁሉም የNFC ካርድ ስካኖች የኦዲት መዝገብ",
    history: "የስካን ታሪክ",
    cardUid: "የካርድ UID",
    type: "ዓይነት",
    reference: "ማጣቀሻ",
    scanType: "የስካን ዓይነት",
    location: "አካባቢ",
    scannedAt: "የተስካነበት ጊዜ",
    noLogs: "የስካን ምዝገባዎች የሉም",
  },
  om: {
    title: "Galmeewwan Iskaanii NFC",
    description: "Ragaa odiitii iskaanii kaardii NFC hunda",
    history: "Seenaa Iskaanii",
    cardUid: "UID Kaardii",
    type: "Gosa",
    reference: "Wabii",
    scanType: "Gosa Iskaanii",
    location: "Bakka",
    scannedAt: "Yeroo Iskaaneffame",
    noLogs: "Galmeewwan iskaanii hin jiru",
  },
  ti: {
    title: "መዝገባት ስካን NFC",
    description: "ኦዲት መዝገብ ኩሉ ስካን ካርድ NFC",
    history: "ታሪኽ ስካን",
    cardUid: "UID ካርድ",
    type: "ዓይነት",
    reference: "መወከሲ",
    scanType: "ዓይነት ስካን",
    location: "ቦታ",
    scannedAt: "ዝተስካነሉ ግዜ",
    noLogs: "መዝገባት ስካን የለን",
  },
}

export default function ScanLogsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: logsData, isLoading } = useNfcScanLogs()
  const logs = (logsData as any[]) ?? []

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />
      <Card>
        <CardHeader><CardTitle>{t.history}</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 font-medium">{t.cardUid}</th>
                  <th className="pb-3 font-medium">{t.type}</th>
                  <th className="pb-3 font-medium">{t.reference}</th>
                  <th className="pb-3 font-medium">{t.scanType}</th>
                  <th className="pb-3 font-medium">{t.location}</th>
                  <th className="pb-3 font-medium">{t.scannedAt}</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr><td className="py-8 text-center text-muted-foreground" colSpan={6}>{t.noLogs}</td></tr>
                ) : logs.map((l: any) => (
                  <tr key={l.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="py-3 font-mono text-xs">{l.card_uid}</td>
                    <td className="py-3 capitalize">{l.reference_type}</td>
                    <td className="py-3 font-mono text-xs">{l.reference_id}</td>
                    <td className="py-3 capitalize">{l.scan_type}</td>
                    <td className="py-3">{l.reader_location || "—"}</td>
                    <td className="py-3 text-muted-foreground text-xs">{new Date(l.scanned_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
