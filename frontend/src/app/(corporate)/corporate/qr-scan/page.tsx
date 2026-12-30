"use client"

import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/ui/page-header"
import { nfcV2Service } from "@/services/api"
import { toast } from "@/hooks/use-toast"
import { Scan, QrCode, CheckCircle, XCircle, User, Camera, CameraOff } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const CARD_COLORS: Record<string, string> = {
  student: "bg-blue-50 border-blue-200 text-blue-700",
  staff: "bg-purple-50 border-purple-200 text-purple-700",
  parent: "bg-teal-50 border-teal-200 text-teal-700",
  employee: "bg-emerald-50 border-emerald-200 text-emerald-700",
}

const COPY = {
  en: {
    pageTitle: "QR Scan",
    pageDesc: "Scan QR code on card to identify cardholder (iOS & Android)",
    scannerTitle: "QR Scanner",
    scannerDesc: "Point camera at the QR code on the card",
    cameraOff: "Camera off",
    startCamera: "Start Camera",
    stopCamera: "Stop Camera",
    manualHint: "Or enter UID manually",
    manualPlaceholder: "e.g. 04:A7:12:9C:B1",
    scan: "Scan",
    scanType: "Scan Type",
    verification: "Verification",
    attendance: "Attendance",
    gate: "Gate Entry",
    library: "Library",
    cafeteria: "Cafeteria",
    resultTitle: "Scan Result",
    resultDesc: "Cardholder information will appear here",
    noScan: "No scan yet. Scan a QR code to begin.",
    unknown: "Unknown",
    cardUid: "Card UID:",
    reference: "Reference:",
    toastQrScanned: "QR scanned",
    cameraError: "Camera error",
    cannotAccessCamera: "Cannot access camera",
    cardNotFound: "Card not found",
    enterUid: "Enter a card UID",
  },
  am: {
    pageTitle: "QR ስካን",
    pageDesc: "ባለቤቱን ለመለየት በካርዱ ላይ ያለውን QR ኮድ ስካን ያድርጉ (iOS እና Android)",
    scannerTitle: "QR ስካነር",
    scannerDesc: "ካሜራውን በካርዱ ላይ ያለው የQR ኮድ ላይ ያቅርቡ",
    cameraOff: "ካሜራ ተዘግቷል",
    startCamera: "ካሜራ ጀምር",
    stopCamera: "ካሜራ አቁም",
    manualHint: "ወይም UID በእጅ ያስገቡ",
    manualPlaceholder: "e.g. 04:A7:12:9C:B1",
    scan: "ስካን",
    scanType: "የስካን ዓይነት",
    verification: "ማረጋገጫ",
    attendance: "መገኘት",
    gate: "የበር መግቢያ",
    library: "ቤተ መጻሕፍት",
    cafeteria: "ካፊቴሪያ",
    resultTitle: "የስካን ውጤት",
    resultDesc: "የካርድ ባለቤት መረጃ እዚህ ይታያል",
    noScan: "እስካሁን ስካን አልተደረገም። ለመጀመር QR ኮድ ስካን ያድርጉ።",
    unknown: "ያልታወቀ",
    cardUid: "የካርድ UID:",
    reference: "ማጣቀሻ:",
    toastQrScanned: "QR ተስካኗል",
    cameraError: "የካሜራ ስህተት",
    cannotAccessCamera: "ካሜራን መድረስ አልተቻለም",
    cardNotFound: "ካርድ አልተገኘም",
    enterUid: "የካርድ UID ያስገቡ",
  },
  om: {
    pageTitle: "QR Iskaan",
    pageDesc: "Eenyummaa qabata kaardii beekuuf kaardii irra QR iskaan godhi (iOS fi Android)",
    scannerTitle: "Iskaanaa QR",
    scannerDesc: "Kaameeraa gara koodii QR kaardii irra jiru qajeelchi",
    cameraOff: "Kaameeraan dhaamameera",
    startCamera: "Kaameeraa jalqabi",
    stopCamera: "Kaameeraa dhaabi",
    manualHint: "Yookaan UID harkaan galchi",
    manualPlaceholder: "e.g. 04:A7:12:9C:B1",
    scan: "Iskaan",
    scanType: "Gosa Iskaanaa",
    verification: "Mirkaneessa",
    attendance: "Argannaa",
    gate: "Seensa Balbalaa",
    library: "Mana Kitaabaa",
    cafeteria: "Kafiteeriyaa",
    resultTitle: "Bu'aa Iskaanaa",
    resultDesc: "Odeeffannoon qabata kaardii asitti mul'ata",
    noScan: "Iskaan ammaaf hin jiru. Jalqabuuf koodii QR iskaan godhi.",
    unknown: "Hin beekamu",
    cardUid: "UID Kaardii:",
    reference: "Wabii:",
    toastQrScanned: "QR iskaafameera",
    cameraError: "Dogoggora kaameeraa",
    cannotAccessCamera: "Kaameeraa argachuu hin dandeenye",
    cardNotFound: "Kaardiin hin argamne",
    enterUid: "UID kaardii galchi",
  },
  ti: {
    pageTitle: "ስካን QR",
    pageDesc: "ንባለቤት ካርድ ንምልዓል ኣብ ካርድ ዘሎ QR ኮድ ስካን ግበር (iOS & Android)",
    scannerTitle: "ስካነር QR",
    scannerDesc: "ካመራ ናብቲ ኣብ ካርድ ዘሎ ኮድ QR ኣቕንዕ",
    cameraOff: "ካመራ ተዓጺዩ",
    startCamera: "ካመራ ጀምር",
    stopCamera: "ካመራ ኣቁም",
    manualHint: "ወይ UID ብኢድ ኣእቱ",
    manualPlaceholder: "ኣብነት፡ 04:A7:12:9C:B1",
    scan: "ስካን",
    scanType: "ዓይነት ስካን",
    verification: "ምርግጋጽ",
    attendance: "ምጽኣት",
    gate: "መእተዊ ደገ",
    library: "ቤት መጻሕፍቲ",
    cafeteria: "ካፍቴርያ",
    resultTitle: "ውጽኢት ስካን",
    resultDesc: "ሓበሬታ ባለቤት ካርድ ኣብዚ ይቀርብ",
    noScan: "ክሳብ ሕጂ ስካን የለን። ንምጅማር QR ኮድ ስካን ግበር።",
    unknown: "ዘይፈልጥ",
    cardUid: "UID ካርድ:",
    reference: "ማጣቀሻ:",
    toastQrScanned: "QR ተስካኒዩ",
    cameraError: "ጌጋ ካመራ",
    cannotAccessCamera: "ናብ ካመራ ክብጻሕ ኣይከኣለን",
    cardNotFound: "ካርድ ኣይተረኽበን",
    enterUid: "UID ካርድ ኣእቱ",
  },
}

export default function QrScanPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [scanning, setScanning] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [manualUid, setManualUid] = useState("")
  const [scanType, setScanType] = useState("verification")
  const scannerRef = useRef<any>(null)

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        try { scannerRef.current.stop() } catch { /* ignore */ }
      }
    }
  }, [])

  const startScanner = async () => {
    try {
      const { Html5Qrcode } = await import("html5-qrcode")
      const scanner = new Html5Qrcode("qr-reader")
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText: string) => {
          scanner.stop().catch(() => {})
          setManualUid(decodedText.trim())
          setScanning(false)
          toast({ title: t.toastQrScanned, description: decodedText.trim() })
          doScanWithUid(decodedText.trim())
        },
        () => { /* ignore partial scans */ },
      )
      setScanning(true)
    } catch (err: any) {
      toast({ title: t.cameraError, description: err.message || t.cannotAccessCamera, variant: "destructive" })
    }
  }

  const stopScanner = () => {
    if (scannerRef.current) {
      scannerRef.current.stop().catch(() => {})
      scannerRef.current = null
    }
    setScanning(false)
  }

  const doScanWithUid = async (uid: string) => {
    setResult(null)
    try {
      const res = await nfcV2Service.scan({ card_uid: uid, scan_type: scanType } as any)
      setResult(res.data)
    } catch (err: any) {
      setResult({ success: false, message: err.response?.data?.detail || t.cardNotFound })
    }
  }

  const doManualScan = async () => {
    if (!manualUid) { toast({ title: t.enterUid, variant: "destructive" }); return }
    await doScanWithUid(manualUid)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.pageTitle} description={t.pageDesc} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5" /> {t.scannerTitle}
            </CardTitle>
            <CardDescription>{t.scannerDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              id="qr-reader"
              className={`w-full aspect-square max-w-[320px] mx-auto rounded-lg overflow-hidden border ${scanning ? "" : "bg-muted flex items-center justify-center"}`}
            >
              {!scanning && (
                <div className="text-center text-muted-foreground p-8">
                  <QrCode className="h-12 w-12 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">{t.cameraOff}</p>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              {!scanning ? (
                <Button onClick={startScanner} className="w-full">
                  <Camera className="h-4 w-4 mr-2" /> {t.startCamera}
                </Button>
              ) : (
                <Button onClick={stopScanner} variant="outline" className="w-full">
                  <CameraOff className="h-4 w-4 mr-2" /> {t.stopCamera}
                </Button>
              )}
            </div>

            <div className="border-t pt-4">
              <p className="text-sm font-medium mb-2">{t.manualHint}</p>
              <div className="flex gap-2">
                <input
                  value={manualUid}
                  onChange={e => setManualUid(e.target.value)}
                  placeholder={t.manualPlaceholder}
                  className="flex h-10 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                  onKeyDown={e => e.key === "Enter" && doManualScan()}
                />
                <Button variant="outline" onClick={doManualScan}>{t.scan}</Button>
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
                <option value="gate">{t.gate}</option>
                <option value="library">{t.library}</option>
                <option value="cafeteria">{t.cafeteria}</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" /> {t.resultTitle}
            </CardTitle>
            <CardDescription>{t.resultDesc}</CardDescription>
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
                    <div><span className="text-muted-foreground">{t.cardUid}</span> <span className="font-mono text-xs">{result.card_uid}</span></div>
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
