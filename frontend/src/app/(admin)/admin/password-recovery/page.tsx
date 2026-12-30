"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/hooks/use-toast"
import { recoveryService } from "@/services/api"
import { Loader2, Key, Shield, Terminal, AlertCircle, CheckCircle2 } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "Password Recovery Management",
    tempPasswordTab: "Temp Password", recoveryCodesTab: "Recovery Codes", emergencyTokenTab: "Emergency Token",
    generateTempPassword: "Generate Temporary Password", targetUserId: "Target User ID", userUuid: "User UUID",
    reason: "Reason", defaultReason: "Administrator-initiated password reset",
    tempPasswordGenerated: "Temporary password generated", failedToGenerate: "Failed to generate",
    tempPasswordOneTime: "Temporary Password (one-time use)", copy: "Copy",
    expires: "Expires:", changeOnFirstLogin: "User must change on first login",
    generate10Codes: "Generate 10 Codes", tenCodesGenerated: "10 recovery codes generated",
    noRecoveryCodes: "No recovery codes generated. Click Generate 10 Codes to create new recovery codes for the current user.",
    generateEmergencyToken: "Generate Emergency Recovery Token", emergencyTokenGenerated: "Emergency token generated",
    emergencyRecoveryToken: "Emergency Recovery Token", serverCommand: "Server command:", generateToken: "Generate Token",
  },
  am: {
    heading: "የይለፍ ቃል መልሶ ማግኛ አስተዳደር",
    tempPasswordTab: "ጊዜያዊ የይለፍ ቃል", recoveryCodesTab: "የመልሶ ማግኛ ኮዶች", emergencyTokenTab: "የአደጋ ጊዜ ቶከን",
    generateTempPassword: "ጊዜያዊ የይለፍ ቃል ፍጠር", targetUserId: "የታለመ የተጠቃሚ መለያ", userUuid: "የተጠቃሚ UUID",
    reason: "ምክንያት", defaultReason: "በአስተዳዳሪ የተጀመረ የይለፍ ቃል መቀየር",
    tempPasswordGenerated: "ጊዜያዊ የይለፍ ቃል ተፈጥሯል", failedToGenerate: "መፍጠር አልተሳካም",
    tempPasswordOneTime: "ጊዜያዊ የይለፍ ቃል (አንድ ጊዜ ብቻ)", copy: "ቅዳ",
    expires: "ያበቃል፡", changeOnFirstLogin: "ተጠቃሚው በመጀመሪያ ግቤት ላይ መቀየር አለበት",
    generate10Codes: "10 ኮዶች ፍጠር", tenCodesGenerated: "10 የመልሶ ማግኛ ኮዶች ተፈጥረዋል",
    noRecoveryCodes: "እስካሁን ምንም የመልሶ ማግኛ ኮድ አልተፈጠረም። ለአሁኑ ተጠቃሚ አዲስ የመልሶ ማግኛ ኮዶች ለመፍጠር «10 ኮዶች ፍጠር» ይጫኑ።",
    generateEmergencyToken: "የአደጋ ጊዜ መልሶ ማግኛ ቶከን ፍጠር", emergencyTokenGenerated: "የአደጋ ጊዜ ቶከን ተፈጥሯል",
    emergencyRecoveryToken: "የአደጋ ጊዜ መልሶ ማግኛ ቶከን", serverCommand: "የአገልጋይ ትዕዛዝ፡", generateToken: "ቶከን ፍጠር",
  },
  om: {
    heading: "Bulchiinsa Deebisuu Jecha Darbii",
    tempPasswordTab: "Jecha Darbii Yeroo", recoveryCodesTab: "Koodiiwwan Deebisuu", emergencyTokenTab: "Toonkii Balaa",
    generateTempPassword: "Jecha Darbii Yeroo Uumi", targetUserId: "Eenyummaa Fayyadamaa Karoorfame", userUuid: "UUID Fayyadamaa",
    reason: "Sababa", defaultReason: "Jecha darbii deebisuu kan bulchaan jalqabe",
    tempPasswordGenerated: "Jechi darbii yeroo uumameera", failedToGenerate: "Uumuun hin milkoofne",
    tempPasswordOneTime: "Jecha Darbii Yeroo (al tokko qofa)", copy: "Koppii",
    expires: "Yeroon xumuramu:", changeOnFirstLogin: "Fayyadamaan seenuu jalqabaa irratti jijjiiruu qaba",
    generate10Codes: "Koodii 10 Uumi", tenCodesGenerated: "Koodiiwwan deebisuu 10 uumamaniiru",
    noRecoveryCodes: "Koodiiwwan deebisuu hin uumamne. Koodiiwwan deebisuu haaraa fayyadamaa ammaaf uumuuf \"Koodii 10 Uumi\" tuqi.",
    generateEmergencyToken: "Toonkii Deebisuu Balaa Uumi", emergencyTokenGenerated: "Toonkiin balaa uumameera",
    emergencyRecoveryToken: "Toonkii Deebisuu Balaa", serverCommand: "Ajaja searvarii:", generateToken: "Toonkii Uumi",
  },
  ti: {
    heading: "ኣስተዳደር ምምላስ ቃል መሕለፊ",
    tempPasswordTab: "ጊዜያዊ ቃል መሕለፊ", recoveryCodesTab: "ኮዳት ምምላስ", emergencyTokenTab: "ቶከን ህጹጽ",
    generateTempPassword: "ጊዜያዊ ቃል መሕለፊ ፍጠር", targetUserId: "መታወቂያ ተጠቃሚ ዕላማ", userUuid: "UUID ተጠቃሚ",
    reason: "ምኽንያት", defaultReason: "ብኣማሓዳሪ ዝተጀመረ ምቕያር ቃል መሕለፊ",
    tempPasswordGenerated: "ጊዜያዊ ቃል መሕለፊ ተፈጢሩ", failedToGenerate: "ምፍጣር ኣይተኻእለን",
    tempPasswordOneTime: "ጊዜያዊ ቃል መሕለፊ (ሓደ ግዜ ጥራይ)", copy: "ቕዳሕ",
    expires: "ዝውዳእ:", changeOnFirstLogin: "ተጠቃሚ ኣብ ቀዳማይ እቶት ክቕይሮ ኣለዎ",
    generate10Codes: "10 ኮዳት ፍጠር", tenCodesGenerated: "10 ኮዳት ምምላስ ተፈጢሮም",
    noRecoveryCodes: "ክሳብ ሕጂ ኮዳት ምምላስ ኣይተፈጥሩን። ንእዋናዊ ተጠቃሚ ሓድሽ ኮዳት ምምላስ ንምፍጣር «10 ኮዳት ፍጠር» ጠውቕ።",
    generateEmergencyToken: "ቶከን ምምላስ ህጹጽ ፍጠር", emergencyTokenGenerated: "ቶከን ህጹጽ ተፈጢሩ",
    emergencyRecoveryToken: "ቶከን ምምላስ ህጹጽ", serverCommand: "ትእዛዝ ኣገልጋሊ:", generateToken: "ቶከን ፍጠር",
  },
}

export default function AdminPasswordRecoveryPage() {
  const [activeTab, setActiveTab] = useState<"temp" | "codes" | "emergency">("temp")
  const [lang] = useLang()
  const t = pick(COPY, lang)

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">{t.heading}</h1>

      <div className="flex gap-2 mb-6">
        <Button variant={activeTab === "temp" ? "default" : "outline"} onClick={() => setActiveTab("temp")}>
          <Key className="h-4 w-4 mr-2" /> {t.tempPasswordTab}
        </Button>
        <Button variant={activeTab === "codes" ? "default" : "outline"} onClick={() => setActiveTab("codes")}>
          <Shield className="h-4 w-4 mr-2" /> {t.recoveryCodesTab}
        </Button>
        <Button variant={activeTab === "emergency" ? "default" : "outline"} onClick={() => setActiveTab("emergency")}>
          <Terminal className="h-4 w-4 mr-2" /> {t.emergencyTokenTab}
        </Button>
      </div>

      {activeTab === "temp" && <GenerateTempPassword />}
      {activeTab === "codes" && <ManageCodes />}
      {activeTab === "emergency" && <GenerateEmergencyToken />}
    </div>
  )
}

function GenerateTempPassword() {
  const [targetUserId, setTargetUserId] = useState("")
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [reason, setReason] = useState(t.defaultReason)
  const [result, setResult] = useState<{ temp_password: string; expires_at: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setResult(null)
    try {
      const res = await recoveryService.generateTempPassword({ target_user_id: targetUserId, reason })
      setResult(res.data)
      toast({ title: t.tempPasswordGenerated })
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.failedToGenerate, variant: "destructive" })
    }
    setLoading(false)
  }

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 3000)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.generateTempPassword}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">{t.targetUserId}</label>
            <Input placeholder={t.userUuid} value={targetUserId} onChange={e => setTargetUserId(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">{t.reason}</label>
            <Textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {t.generateTempPassword}
          </Button>
        </form>

        {result && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-yellow-700" />
              <span className="text-sm font-medium text-yellow-800">{t.tempPasswordOneTime}</span>
            </div>
            <div className="flex items-center justify-between bg-white rounded p-3 border">
              <code className="font-mono text-lg tracking-widest">{result.temp_password}</code>
              <Button variant="outline" size="sm" onClick={() => handleCopy(result.temp_password)}>
                {copied ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : t.copy}
              </Button>
            </div>
            <p className="text-xs text-yellow-700">
              {t.expires} {new Date(result.expires_at).toLocaleString()} &middot; {t.changeOnFirstLogin}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ManageCodes() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [codes, setCodes] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [copiedIndex, setCopiedIndex] = useState(-1)

  const handleGenerate = async () => {
    setLoading(true)
    try {
      const res = await recoveryService.generateRecoveryCodes()
      setCodes(res.data?.codes || [])
      toast({ title: t.tenCodesGenerated })
    } catch {
      toast({ title: t.failedToGenerate, variant: "destructive" })
    }
    setLoading(false)
  }

  const handleCopy = (code: string, index: number) => {
    navigator.clipboard.writeText(code)
    setCopiedIndex(index)
    setTimeout(() => setCopiedIndex(-1), 2000)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{t.recoveryCodesTab}</CardTitle>
          <Button onClick={handleGenerate} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {t.generate10Codes}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {codes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noRecoveryCodes}</p>
        ) : (
          <div className="space-y-2">
            {codes.map((code, idx) => (
              <div key={idx} className="flex items-center justify-between p-2 border rounded">
                <code className="font-mono text-sm tracking-widest">{code}</code>
                <Button variant="ghost" size="sm" onClick={() => handleCopy(code, idx)}>
                  {copiedIndex === idx ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : t.copy}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function GenerateEmergencyToken() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [targetUserId, setTargetUserId] = useState("")
  const [result, setResult] = useState<{ token: string; expires_at: string; command: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setResult(null)
    try {
      const res = await recoveryService.generateEmergencyToken({ target_user_id: targetUserId })
      setResult(res.data)
      toast({ title: t.emergencyTokenGenerated })
    } catch (err: any) {
      toast({ title: err?.response?.data?.detail || t.failedToGenerate, variant: "destructive" })
    }
    setLoading(false)
  }

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 3000)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.generateEmergencyToken}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium">{t.targetUserId}</label>
            <Input placeholder={t.userUuid} value={targetUserId} onChange={e => setTargetUserId(e.target.value)} required />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {t.generateToken}
          </Button>
        </form>

        {result && (
          <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-orange-700" />
              <span className="text-sm font-medium text-orange-800">{t.emergencyRecoveryToken}</span>
            </div>
            <div className="bg-white rounded p-3 border">
              <p className="text-xs text-muted-foreground mb-1">{t.serverCommand}</p>
              <code className="text-sm font-mono block bg-gray-100 p-2 rounded">{result.command}</code>
            </div>
            <div className="flex items-center justify-between bg-white rounded p-3 border">
              <code className="text-xs font-mono break-all">{result.token}</code>
              <Button variant="outline" size="sm" onClick={() => handleCopy(result.token)}>
                {copied ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : t.copy}
              </Button>
            </div>
            <p className="text-xs text-orange-700">{t.expires} {new Date(result.expires_at).toLocaleString()}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
