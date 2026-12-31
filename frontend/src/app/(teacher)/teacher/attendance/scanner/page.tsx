"use client"

import { useEffect, useRef, useState } from "react"
import { hrService } from "@/services/api"
import { spineService } from "@/services/spine"
import { useClasses, useSections } from "@/hooks/queries"
import { Html5Qrcode } from "html5-qrcode"
import { pick, useLang } from "@/lib/i18n"

const SCANNER_ID = "qr-reader"

const COPY = {
  en: {
    heading: "QR Attendance Scanner",
    subheading: "Scan student QR codes to mark attendance.",
    classLabel: "Class",
    selectClass: "Select class",
    sectionLabel: "Section",
    allSections: "All sections",
    dateLabel: "Date",
    startScanner: "Start Scanner",
    stopScanner: "Stop Scanner",
    cameraError: "Camera access denied or not available",
    scanFailed: "Failed to mark attendance",
    scannedStudents: "Scanned Students ({count})",
    behaviorTitle: "Behaviour note",
    behaviorHint: "Optional: record what you saw during this scan.",
    categoryPositive: "Positive",
    categoryNeutral: "Neutral",
    categoryWarning: "Warning",
    categoryNegative: "Negative",
    notePlaceholder: "What happened? (optional)",
    saveNote: "Save behaviour note",
    savingNote: "Saving…",
    noteSaved: "Behaviour note saved",
    noteFailed: "Could not save the behaviour note",
  },
  am: {
    heading: "የQR መገኘት ስካነር",
    subheading: "የተማሪዎችን QR ኮድ በመቃኘት መገኘትን ይመዝግቡ።",
    classLabel: "ክፍል",
    selectClass: "ክፍል ይምረጡ",
    sectionLabel: "ክፍልፍል",
    allSections: "ሁሉም ክፍልፍሎች",
    dateLabel: "ቀን",
    startScanner: "ስካነር ጀምር",
    stopScanner: "ስካነር አቁም",
    cameraError: "የካሜራ መዳረሻ ተከልክሏል ወይም አይገኝም",
    scanFailed: "መገኘትን መመዝገብ አልተሳካም",
    scannedStudents: "የተቃኙ ተማሪዎች ({count})",
    behaviorTitle: "የባህርይ ማስታወሻ",
    behaviorHint: "አማራጭ፡ በዚህ ስካን ወቅት ያዩትን ይመዝግቡ።",
    categoryPositive: "አዎንታዊ",
    categoryNeutral: "መደበኛ",
    categoryWarning: "ማስጠንቀቂያ",
    categoryNegative: "አሉታዊ",
    notePlaceholder: "ምን ተከሰተ? (አማራጭ)",
    saveNote: "የባህርይ ማስታወሻ አስቀምጥ",
    savingNote: "በማስቀመጥ ላይ…",
    noteSaved: "የባህርይ ማስታወሻ ተቀምጧል",
    noteFailed: "የባህርይ ማስታወሻውን ማስቀመጥ አልተሳካም",
  },
  om: {
    heading: "Iskanaara Argannaa QR",
    subheading: "Koodii QR barattootaa iskaan gochuun argannaa galmeessi.",
    classLabel: "Kutaa",
    selectClass: "Kutaa filadhu",
    sectionLabel: "Kutaa xiqqaa",
    allSections: "Kutaa xiqqaa hunda",
    dateLabel: "Guyyaa",
    startScanner: "Iskanaara jalqabi",
    stopScanner: "Iskanaara dhaabi",
    cameraError: "Eeyyamni kaameraa dhorkameera yookaan hin jiru",
    scanFailed: "Argannaa galmeessuu hin milkoofne",
    scannedStudents: "Barattoota Iskaanaman ({count})",
    behaviorTitle: "Yaadannoo Amalaa",
    behaviorHint: "Filannoo: iskanaa kana keessatti waan argan jadhu.",
    categoryPositive: "Gaarii",
    categoryNeutral: "Giddu-galeessa",
    categoryWarning: "Akeekkachiisa",
    categoryNegative: "Gadhee",
    notePlaceholder: "Maal ta'e? (filannoo)",
    saveNote: "Yaadannoo amalaa olkaa'i",
    savingNote: "Olkaa'aa jira…",
    noteSaved: "Yaadannoon amalaa olkaa'ameera",
    noteFailed: "Yaadannoo amalaa olkaa'uun hin milkoofne",
  },
  ti: {
    heading: "ናይ QR ምጽኣት ስካነር",
    subheading: "ናይ ተማሃሮ QR ኮድ ብምስካን ምጽኣት ኣርም።",
    classLabel: "ክፍሊ",
    selectClass: "ክፍሊ ምረጽ",
    sectionLabel: "ሴክሽን",
    allSections: "ኩሎም ሴክሽናት",
    dateLabel: "ዕለት",
    startScanner: "ስካነር ጀምር",
    stopScanner: "ስካነር ኣቁም",
    cameraError: "ፍቃድ ካሜራ ተኸልኪሉ ወይ ኣይተረኽበን",
    scanFailed: "ምጽኣት ምምዝጋብ ኣይተኻእለን",
    scannedStudents: "ዝተስካኑ ተማሃሮ ({count})",
    behaviorTitle: "ናይ ባህሪ መዝገብ",
    behaviorHint: "ኣማራጺ፡ ኣብዚ ስካን ዝረኣኻዮ ምዝገብ።",
    categoryPositive: "ኣወንታዊ",
    categoryNeutral: "ማእከላይ",
    categoryWarning: "መትሓዚ",
    categoryNegative: "ኣሉታዊ",
    notePlaceholder: "እንታይ ተኸሲቱ? (ኣማራጺ)",
    saveNote: "ናይ ባህሪ መዝገብ ኣቐምጥ",
    savingNote: "ኣብ ምቕማጥ…",
    noteSaved: "ናይ ባህሪ መዝገብ ተቐሚጡ",
    noteFailed: "ናይ ባህሪ መዝገብ ምቕማጥ ኣይተኻእለን",
  },
}

export default function QRScannerPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const [scannerStarted, setScannerStarted] = useState(false)
  const [scanResult, setScanResult] = useState<{ student_id: string; student_name: string; message: string } | null>(null)
  const [scanError, setScanError] = useState("")
  const [scannedList, setScannedList] = useState<{ name: string; time: string }[]>([])
  const [behaviorCategory, setBehaviorCategory] = useState("positive")
  const [behaviorNote, setBehaviorNote] = useState("")
  const [behaviorSaving, setBehaviorSaving] = useState(false)
  const [behaviorMessage, setBehaviorMessage] = useState("")
  const [behaviorError, setBehaviorError] = useState("")

  const [selectedClass, setSelectedClass] = useState("")
  const [selectedSection, setSelectedSection] = useState("")
  const [scanDate, setScanDate] = useState(new Date().toISOString().split("T")[0])
  const { data: classesData } = useClasses()
  const { data: sectionsData } = useSections({})

  const classes = classesData || []
  const sections = selectedClass ? (sectionsData || []).filter((s: any) => s.class_id === selectedClass) : []

  const startScanner = async () => {
    setScanResult(null)
    setScanError("")
    try {
      const scanner = new Html5Qrcode(SCANNER_ID)
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        onScanSuccess,
        () => {},
      )
      setScannerStarted(true)
    } catch {
      setScanError(t.cameraError)
    }
  }

  const stopScanner = async () => {
    if (scannerRef.current) {
      try { await scannerRef.current.stop() } catch {}
      scannerRef.current = null
      setScannerStarted(false)
    }
  }

  const onScanSuccess = async (decodedText: string) => {
    await stopScanner()
    try {
      const res = await hrService.scanAttendance({ qr_uuid: decodedText, date: scanDate })
      const d = res.data as any
      setScanResult({ student_id: d.student_id, student_name: d.student_name, message: d.message })
      setBehaviorMessage("")
      setBehaviorError("")
      setScannedList((prev) => [
        { name: d.student_name, time: new Date().toLocaleTimeString() },
        ...prev,
      ])
    } catch (e: any) {
      setScanError(e?.response?.data?.detail || t.scanFailed)
    }
  }

  const saveBehaviorNote = async () => {
    if (!scanResult?.student_id) return
    setBehaviorSaving(true)
    setBehaviorMessage("")
    setBehaviorError("")
    try {
      await spineService.createBehaviorRecord({
        student_id: scanResult.student_id,
        category: behaviorCategory,
        note: behaviorNote.trim() || undefined,
      })
      setBehaviorMessage(t.noteSaved)
      setBehaviorNote("")
    } catch (e: any) {
      setBehaviorError(e?.response?.data?.detail || t.noteFailed)
    } finally {
      setBehaviorSaving(false)
    }
  }

  useEffect(() => {
    return () => { stopScanner() }
  }, [])

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">{t.heading}</h1>
      <p className="text-gray-600 mb-6">{t.subheading}</p>

      <div className="bg-white rounded-lg shadow-sm border p-6 mb-6 space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t.classLabel}</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">{t.selectClass}</option>
              {classes.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t.sectionLabel}</label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            >
              <option value="">{t.allSections}</option>
              {sections.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t.dateLabel}</label>
            <input
              type="date"
              value={scanDate}
              onChange={(e) => setScanDate(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg text-sm"
            />
          </div>
        </div>

        <div
          id={SCANNER_ID}
          className="w-full aspect-video bg-gray-100 rounded-lg overflow-hidden"
        />

        {!scannerStarted && (
          <button
            onClick={startScanner}
            className="w-full py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
          >
            {t.startScanner}
          </button>
        )}

        {scannerStarted && (
          <button
            onClick={stopScanner}
            className="w-full py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium"
          >
            {t.stopScanner}
          </button>
        )}

        {scanResult && (
          <div className="p-3 bg-green-50 border border-green-200 rounded text-center">
            <p className="font-medium text-green-800">{scanResult.student_name}</p>
            <p className="text-sm text-green-600">{scanResult.message}</p>
          </div>
        )}

        {scanError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded text-center">
            <p className="text-sm text-red-700">{scanError}</p>
          </div>
        )}

        {scanResult?.student_id && (
          <div className="border-t pt-4 space-y-3">
            <div>
              <p className="font-medium text-gray-800">{t.behaviorTitle}</p>
              <p className="text-sm text-gray-500">{t.behaviorHint}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={behaviorCategory}
                onChange={(e) => setBehaviorCategory(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              >
                <option value="positive">{t.categoryPositive}</option>
                <option value="neutral">{t.categoryNeutral}</option>
                <option value="warning">{t.categoryWarning}</option>
                <option value="negative">{t.categoryNegative}</option>
              </select>
              <input
                value={behaviorNote}
                onChange={(e) => setBehaviorNote(e.target.value)}
                placeholder={t.notePlaceholder}
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <button
              onClick={saveBehaviorNote}
              disabled={behaviorSaving}
              className="w-full py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium disabled:opacity-50"
            >
              {behaviorSaving ? t.savingNote : t.saveNote}
            </button>
            {behaviorMessage && <p className="text-sm text-green-700 text-center">{behaviorMessage}</p>}
            {behaviorError && <p className="text-sm text-red-700 text-center">{behaviorError}</p>}
          </div>
        )}
      </div>

      {scannedList.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border p-6">
          <h2 className="text-lg font-semibold mb-4">{t.scannedStudents.replace("{count}", String(scannedList.length))}</h2>
          <div className="space-y-2">
            {scannedList.map((s, i) => (
              <div key={i} className="flex justify-between items-center py-2 border-b last:border-0">
                <span className="text-gray-800">{s.name}</span>
                <span className="text-sm text-gray-500">{s.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
