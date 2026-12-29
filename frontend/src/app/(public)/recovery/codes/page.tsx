"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { toast } from "@/hooks/use-toast"
import { recoveryService } from "@/services/api"
import { Loader2, Shield, Copy, CheckCircle2, AlertCircle } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Recovery Codes",
    remainingOne: "{count} unused code remaining",
    remainingMany: "{count} unused codes remaining",
    generateNew: "Generate New",
    savedToast: "Recovery codes generated — save them securely!",
    generateFailed: "Failed to generate codes",
    saveSecure: "Save these codes in a secure place!",
    eachSingleUse: "Each code can be used only once. These will not be shown again.",
    noneTitle: "No recovery codes generated yet.",
    noneHint: "Generate recovery codes for offline password recovery.",
    used: "Used", active: "Active", copy: "Copy",
  },
  am: {
    title: "የመልሶ ማግኛ ኮዶች",
    remainingOne: "{count} ጥቅም ላይ ያልዋለ ኮድ ቀርቷል",
    remainingMany: "{count} ጥቅም ላይ ያልዋሉ ኮዶች ቀርተዋል",
    generateNew: "አዲስ ፍጠር",
    savedToast: "የመልሶ ማግኛ ኮዶች ተፈጥረዋል — በአስተማማኝ ቦታ ያስቀምጧቸው!",
    generateFailed: "ኮዶችን መፍጠር አልተሳካም",
    saveSecure: "እነዚህን ኮዶች በአስተማማኝ ቦታ ያስቀምጡ!",
    eachSingleUse: "እያንዳንዱ ኮድ አንድ ጊዜ ብቻ ሊያገለግል ይችላል። እንደገና አይታዩም።",
    noneTitle: "እስካሁን ምንም የመልሶ ማግኛ ኮድ አልተፈጠረም።",
    noneHint: "ከመስመር ውጭ የይለፍ ቃል መመለሻ ለማግኘት የመልሶ ማግኛ ኮዶችን ይፍጠሩ።",
    used: "ጥቅም ላይ የዋለ", active: "ንቁ", copy: "ቅዳ",
  },
  om: {
    title: "Koodiiwwan Deebii",
    remainingOne: "Koodiin hin fayyadamne {count} hafeera",
    remainingMany: "Koodiiwwan hin fayyadamne {count} hafanii jiru",
    generateNew: "Haaraa Uumi",
    savedToast: "Koodiiwwan deebii uumamaniiru — isaanii bakka nagaa keessa olkaa'ii!",
    generateFailed: "Koodiiwwan uumuu hin dandeenye",
    saveSecure: "Koodiiwwan kana bakka nagaa keessa olkaa'aa!",
    eachSingleUse: "Koodiin tokkoon tokkoon isaa yeroo tokko qofa fayyadama. Irra deebi'anii hin mul'atanu.",
    noneTitle: "Ammaaf koodiin deebii hin uumamne.",
    noneHint: "Deebii jecha darbii interneetii alaaf koodiiwwan uumi.",
    used: "Fayyadame", active: "Hojii irra jira", copy: "Koppi",
  },
  ti: {
    title: "ናይ መመልሲ ኮዳት",
    remainingOne: "{count} ዘይተጠቀምካዮ ኮድ ተሪፉ",
    remainingMany: "{count} ዘይተጠቀምካዮም ኮዳት ተሪፎም",
    generateNew: "ሓድሽ ፍጠር",
    savedToast: "ናይ መመልሲ ኮዳት ተፈጢሮም — ብጥንቃቐ ዓቅቦም!",
    generateFailed: "ኮዳት ምፍጣር ኣይተኻእለን",
    saveSecure: "እዞም ኮዳት ብውሕስነት ዓቅቦም!",
    eachSingleUse: "ነፍሲ ወከፍ ኮድ ሓደ ግዜ ጥራይ ይጥቀም። ከም ድግግሞሽ ኣይክርአዩን እዮም።",
    noneTitle: "ክሳብ ሕጂ ዝተፈጠረ ናይ መመልሲ ኮድ የለን።",
    noneHint: "ንኦፍላይን ፓስዎርድ መመልሲ ናይ መመልሲ ኮዳት ፍጠሩ።",
    used: "ተጠቂሙ", active: "ንጡፍ", copy: "ቅዳሕ",
  },
}

interface CodeItem {
  id: string
  prefix: string
  is_used: boolean
  created_at: string
  expires_at: string | null
}

export default function RecoveryCodesPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [codes, setCodes] = useState<CodeItem[]>([])
  const [newCodes, setNewCodes] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [copiedIndex, setCopiedIndex] = useState(-1)

  const fetchCodes = async () => {
    try {
      const res = await recoveryService.listRecoveryCodes()
      setCodes(res.data?.codes || [])
    } catch { /* ignore */ }
    setLoading(false)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchCodes()
  }, [])

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const res = await recoveryService.generateRecoveryCodes()
      setNewCodes(res.data?.codes || [])
      toast({ title: t.savedToast })
      await fetchCodes()
    } catch {
      toast({ title: t.generateFailed, variant: "destructive" })
    }
    setGenerating(false)
  }

  const handleCopy = (code: string, index: number) => {
    navigator.clipboard.writeText(code)
    setCopiedIndex(index)
    setTimeout(() => setCopiedIndex(-1), 2000)
  }

  const remaining = codes.filter(c => !c.is_used).length

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Shield className="h-6 w-6 text-primary" />
              <div>
                <CardTitle className="text-xl">{t.title}</CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  {(remaining === 1 ? t.remainingOne : t.remainingMany).replace("{count}", String(remaining))}
                </p>
              </div>
            </div>
            <Button onClick={handleGenerate} disabled={generating}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {t.generateNew}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {newCodes.length > 0 && (
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
              <div className="flex items-center gap-2 mb-3">
                <AlertCircle className="h-4 w-4 text-yellow-700" />
                <span className="text-sm font-medium text-yellow-800">{t.saveSecure}</span>
              </div>
              <div className="space-y-2">
                {newCodes.map((code, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-white rounded p-2 border">
                    <code className="font-mono text-sm tracking-widest">{code}</code>
                    <Button variant="ghost" size="sm" aria-label={t.copy} onClick={() => handleCopy(code, idx)}>
                      {copiedIndex === idx ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                ))}
              </div>
              <p className="text-xs text-yellow-700 mt-2">{t.eachSingleUse}</p>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : codes.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <p>{t.noneTitle}</p>
              <p className="text-sm mt-1">{t.noneHint}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {codes.map((code) => (
                <div key={code.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <code className="font-mono text-sm">{code.prefix}••••••••</code>
                    <Badge variant={code.is_used ? "secondary" : "outline"}>
                      {code.is_used ? t.used : t.active}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
