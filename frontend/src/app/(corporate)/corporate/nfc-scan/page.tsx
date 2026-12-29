"use client"

import { useState, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/ui/page-header"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Scan, CheckCircle, XCircle, User, Smartphone, Loader2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    enterUid: "Enter a card UID",
    cardNotFound: "Card not found",
    nfcNotSupported: "Web NFC not supported",
    nfcNotSupportedDesc: "Use Android Chrome or a dedicated reader",
    cardRead: "Card read via NFC",
    cardDetected: "Card detected",
    tryManual: "Try entering the UID manually",
    nfcReadError: "NFC read error",
    nfcError: "NFC error",
    title: "NFC Scan",
    subtitle: "Tap or enter a card UID to identify the cardholder",
    scanCard: "Scan Card",
    scanCardDesc: "Enter the NFC card UID or use your phone's NFC reader",
    cardUid: "Card UID",
    readViaNfc: "Read via phone NFC",
    scanType: "Scan Type",
    verification: "Verification",
    attendance: "Attendance",
    gateEntry: "Gate Entry",
    library: "Library",
    cafeteria: "Cafeteria",
    scanning: "Scanning...",
    scanResult: "Scan Result",
    scanResultDesc: "Cardholder information will appear here",
    noScan: "No scan yet. Tap a card to begin.",
    unknown: "Unknown",
    reference: "Reference:",
    cardUidLabel: "Card UID:",
  },
  am: {
    enterUid: "የካርድ UID ያስገቡ",
    cardNotFound: "ካርድ አልተገኘም",
    nfcNotSupported: "Web NFC አይደገፍም",
    nfcNotSupportedDesc: "Android Chrome ወይም የተለየ አንባቢ ይጠቀሙ",
    cardRead: "ካርድ በNFC ተነቧል",
    cardDetected: "ካርድ ተመርቷል",
    tryManual: "UID በእጅ ለማስገባት ይሞክሩ",
    nfcReadError: "የNFC ንባብ ስህተት",
    nfcError: "የNFC ስህተት",
    title: "NFC ቅኝት",
    subtitle: "የካርድ ባለቤቱን ለመለየት ካርዱን ይንኩ ወይም የካርድ UID ያስገቡ",
    scanCard: "ካርድ ቃኝ",
    scanCardDesc: "የNFC ካርድ UID ያስገቡ ወይም የስልክዎን NFC አንባቢ ይጠቀሙ",
    cardUid: "የካርድ UID",
    readViaNfc: "በስልክ NFC አንብብ",
    scanType: "የቅኝት ዓይነት",
    verification: "ማረጋገጫ",
    attendance: "መገኘት",
    gateEntry: "የበር መግቢያ",
    library: "ቤተ መጻሕፍት",
    cafeteria: "ካፊቴሪያ",
    scanning: "በመቃኘት ላይ...",
    scanResult: "የቅኝት ውጤት",
    scanResultDesc: "የካርድ ባለቤት መረጃ እዚህ ይታያል",
    noScan: "እስካሁን ቅኝት የለም። ለመጀመር ካርድ ይንኩ።",
    unknown: "ያልታወቀ",
    reference: "ማጣቀሻ፡",
    cardUidLabel: "የካርድ UID፡",
  },
  om: {
    enterUid: "UID kaardii galchi",
    cardNotFound: "Kaardiin hin argamne",
    nfcNotSupported: "Web NFC hin deeggaramu",
    nfcNotSupportedDesc: "Android Chrome yookaan qaraa addaa fayyadami",
    cardRead: "Kaardiin NFC dhaan dubbatameera",
    cardDetected: "Kaardiin adda baafameera",
    tryManual: "UID harkaan galchuun yaali",
    nfcReadError: "Dogoggora dubbisa NFC",
    nfcError: "Dogoggora NFC",
    title: "NFC Sakatta'a",
    subtitle: "Abbaa kaardii adda baasuuf kaardii tuqi yookaan UID kaardii galchi",
    scanCard: "Kaardii Sakatta'i",
    scanCardDesc: "UID kaardii NFC galchi yookaan qaraa NFC bilbila kee fayyadami",
    cardUid: "UID Kaardii",
    readViaNfc: "NFC bilbilaan dubbisi",
    scanType: "Gosa Sakatta'aa",
    verification: "Mirkaneessa",
    attendance: "Argannaa",
    gateEntry: "Seensa Karraa",
    library: "Mana Kitaabaa",
    cafeteria: "Kafiteeriyaa",
    scanning: "Sakatta'aa jira...",
    scanResult: "Bu'aa Sakatta'aa",
    scanResultDesc: "Odeeffannoon abbaa kaardii asitti mul'ata",
    noScan: "Ammaaf dubbisiin hin jiru. Jalqabuuf kaardii tuqi.",
    unknown: "Hin beekamu",
    reference: "Wabii:",
    cardUidLabel: "UID Kaardii:",
  },
  ti: {
    enterUid: "UID ካርድ ኣእቱ",
    cardNotFound: "ካርድ ኣይተረኽበን",
    nfcNotSupported: "Web NFC ኣይድገፍን",
    nfcNotSupportedDesc: "Android Chrome ወይ ተመዲቡ ዘሎ ኣንባቢ ተጠቐም",
    cardRead: "ካርድ ብNFC ተነቢቡ",
    cardDetected: "ካርድ ተለልዩ",
    tryManual: "UID ብኢድ ንምእታው ፈትን",
    nfcReadError: "ጌጋ ንባብ NFC",
    nfcError: "ጌጋ NFC",
    title: "ስካን NFC",
    subtitle: "ንባለቤት ካርድ ንምልዓል ካርድ ጠውቕ ወይ UID ካርድ ኣእቱ",
    scanCard: "ካርድ ቃኝ",
    scanCardDesc: "UID ካርድ NFC ኣእቱ ወይ ኣንባቢ NFC ስልክኻ ተጠቐም",
    cardUid: "UID ካርድ",
    readViaNfc: "ብNFC ስልኪ ኣንብብ",
    scanType: "ዓይነት ስካን",
    verification: "ምርግጋጽ",
    attendance: "ምጽኣት",
    gateEntry: "መእተዊ ደገ",
    library: "ቤት መጻሕፍቲ",
    cafeteria: "ካፍቴርያ",
    scanning: "ይቃኝ ኣሎ...",
    scanResult: "ውጽኢት ስካን",
    scanResultDesc: "ሓበሬታ ባለቤት ካርድ ኣብዚ ይቀርብ",
    noScan: "ክሳብ ሕጂ ስካን የለን። ንምጅማር ካርድ ጠውቕ።",
    unknown: "ዘይፍለጥ",
    reference: "ማጣቀሻ:",
    cardUidLabel: "UID ካርድ:",
  },
}

const CARD_COLORS: Record<string, string> = {
  student: "bg-blue-50 border-blue-200 text-blue-700",
  staff: "bg-purple-50 border-purple-200 text-purple-700",
  parent: "bg-teal-50 border-teal-200 text-teal-700",
  employee: "bg-emerald-50 border-emerald-200 text-emerald-700",
}

function isWebNfcSupported(): boolean {
  return typeof navigator !== "undefined" && "nfc" in navigator
}

export default function NfcScanPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [cardUid, setCardUid] = useState("")
  const [scanType, setScanType] = useState("verification")
  const [scanning, setScanning] = useState(false)
  const [nfcReading, setNfcReading] = useState(false)
  const [result, setResult] = useState<any>(null)

  const doScan = async () => {
    if (!cardUid) { toast({ title: t.enterUid, variant: "destructive" }); return }
    setScanning(true)
    setResult(null)
    try {
      const res = await nfcV2Service.scan({ card_uid: cardUid, scan_type: scanType } as any)
      setResult(res.data)
    } catch (err: any) {
      setResult({ success: false, message: err.response?.data?.detail || t.cardNotFound })
    }
    setScanning(false)
  }

  const readViaNfc = useCallback(async () => {
    if (!isWebNfcSupported()) {
      toast({ title: t.nfcNotSupported, description: t.nfcNotSupportedDesc, variant: "destructive" })
      return
    }
    setNfcReading(true)
    try {
      const ndef = new (window as any).NDEFReader()
      await ndef.scan()
      ndef.addEventListener("reading", ({ message }: any) => {
        for (const record of message.records) {
          if (record.recordType === "text") {
            const decoder = new TextDecoder(record.encoding || "utf-8")
            const text = decoder.decode(record.data)
            setCardUid(text.trim())
            setNfcReading(false)
            toast({ title: t.cardRead, description: text.trim() })
            return
          }
        }
        // Fallback: use serial number if available
        toast({ title: t.cardDetected, description: t.tryManual })
        setNfcReading(false)
      })
      ndef.addEventListener("readingerror", () => {
        toast({ title: t.nfcReadError, variant: "destructive" })
        setNfcReading(false)
      })
    } catch (err: any) {
      toast({ title: t.nfcError, description: err.message, variant: "destructive" })
      setNfcReading(false)
    }
  }, [t])

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.subtitle} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scan className="h-5 w-5" /> {t.scanCard}
            </CardTitle>
            <CardDescription>{t.scanCardDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.cardUid}</label>
              <div className="flex gap-2">
                <Input
                  value={cardUid}
                  onChange={e => setCardUid(e.target.value)}
                  placeholder="e.g. 04:A7:12:9C:B1"
                  onKeyDown={e => e.key === "Enter" && doScan()}
                  autoFocus
                  className="flex-1"
                />
                {isWebNfcSupported() && (
                  <Button variant="outline" onClick={readViaNfc} disabled={nfcReading} title={t.readViaNfc}>
                    {nfcReading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
                  </Button>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">{t.scanType}</label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={scanType}
                onChange={e => setScanType(e.target.value)}
              >
                <option value="verification">{t.verification}</option>
                <option value="attendance">{t.attendance}</option>
                <option value="gate">{t.gateEntry}</option>
                <option value="library">{t.library}</option>
                <option value="cafeteria">{t.cafeteria}</option>
              </select>
            </div>
            <Button onClick={doScan} disabled={scanning} className="w-full">
              {scanning ? t.scanning : t.scanCard}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" /> {t.scanResult}
            </CardTitle>
            <CardDescription>{t.scanResultDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {!result ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Scan className="h-12 w-12 mb-4 opacity-30" />
                <p className="text-sm">{t.noScan}</p>
              </div>
            ) : result.success ? (
              <div className="space-y-4">
                <div className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${CARD_COLORS[result.reference_type] || "bg-green-50 border-green-200"}`}>
                  <CheckCircle className="h-5 w-5 text-green-600" />
                  <span className="font-medium">{result.message}</span>
                </div>
                <div className="rounded-lg border p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    {result.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={result.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
                        <User className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                    <div>
                      <p className="font-semibold">{result.person_name || t.unknown}</p>
                      <Badge variant="outline" className="mt-1 capitalize">{result.reference_type}</Badge>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div><span className="text-muted-foreground">{t.cardUidLabel}</span> <span className="font-mono text-xs">{result.card_uid}</span></div>
                    <div><span className="text-muted-foreground">{t.reference}</span> <span className="font-mono text-xs">{result.reference_id}</span></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <XCircle className="h-5 w-5" />
                <span>{result.message}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
