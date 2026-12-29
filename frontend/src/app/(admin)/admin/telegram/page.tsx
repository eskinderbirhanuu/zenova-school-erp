"use client"

import { useState, useCallback } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { toast } from "@/hooks/use-toast"
import { MessageSquare, Link2, Link2Off, Bot, RefreshCw, Loader2, CheckCircle2, XCircle } from "lucide-react"
import { useTelegramStatus } from "@/hooks/queries"
import api from "@/services/api"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Telegram Bot", description: "Send absence alerts to parents through your school's own Telegram bot",
    needToken: "Please enter a bot token", connected: "Bot connected successfully",
    connectFailed: "Failed to connect bot", disconnected: "Bot disconnected",
    disconnectFailed: "Failed to disconnect bot",
    connectedAs: "Connected as @{bot}", unknown: "Unknown",
    noBot: "No bot connected yet. Parents will not receive Telegram alerts until you connect one.",
    parentsDesc: "Parents who link their Telegram account to this bot receive absence alerts",
    disconnect: "Disconnect Bot", disconnecting: "Disconnecting...",
    connectDesc: "Paste the bot token from BotFather to connect your school",
    beforeYouStart: "Before you start",
    requirement: "You need a bot token from Telegram (BotFather). Telegram must be able to reach this school server over the internet using HTTPS. If the server is only on the local network, Telegram cannot deliver parent messages.",
    step1: "Open Telegram and search for @BotFather",
    step2: "Send /newbot and follow the prompts",
    step3: "Copy the HTTP API token (looks like 123456:ABC-DEF...)",
    step4: "Paste it below and click Connect",
    tokenPlaceholder: "Enter bot token from BotFather",
    connect: "Connect", connecting: "Connecting...",
    howItWorks: "How It Works", howItWorksDesc: "What happens when a student is marked absent",
    linkNote: "Once the bot is connected, each parent links their Telegram account once from the parent portal. The parent presses Connect Telegram, Telegram opens, and they press Start. The account is linked automatically.",
    absentGets: "When a student is marked absent, every linked parent gets:",
    inApp: "An in-app notification (always)",
    telegramMsg: "A Telegram message (only if the parent linked Telegram and turned it on)",
    email: "An email (only if the parent turned email on)",
    outageNote: "A Telegram outage never stops attendance from being saved. Failed messages are written to the server log; they are not shown here.",
    smsNote: "SMS is not available yet and is planned for a later release.",
    disconnectTitle: "Disconnect Telegram bot?",
    disconnectDesc: "Parents linked through this bot stop receiving absence alerts on Telegram immediately. In-app notifications keep working, and parents can be re-linked after a new bot is connected.",
    disconnectConfirm: "Disconnect bot",
    botStatus: "Bot Status", active: "Active", disconnectedStatus: "Disconnected",
    connectedBot: "Connected Bot", botName: "Bot Name", botUsername: "Bot Username",
    parentNote: "Parents link themselves from the parent portal (Connect Telegram button). They never type a password into Telegram. Nothing else is needed from you.",
    connectBotTitle: "Connect a Bot",
  },
  am: {
    title: "የቴሌግራም ቦት", description: "በትምህርት ቤትዎ የራሱ የቴሌግራም ቦት በኩል የመቅረት ማሳወቂያ ለወላጆች ይላኩ",
    needToken: "እባክዎ የቦት ቶከን ያስገቡ", connected: "ቦቱ በተሳካ ሁኔታ ተገናኝቷል",
    connectFailed: "ቦቱን ማገናኘት አልተሳካም", disconnected: "ቦቱ ተቋርጧል",
    disconnectFailed: "ቦቱን ማቋረጥ አልተሳካም",
    connectedAs: "እንደ @{bot} ተገናኝቷል", unknown: "ያልታወቀ",
    noBot: "እስካሁን ቦት አልተገናኘም። እስኪያገናኙ ድረስ ወላጆች የቴሌግራም ማሳወቂያ አያገኙም።",
    parentsDesc: "የቴሌግራም መለያቸውን ከዚህ ቦት ጋር የሚያገናኙ ወላጆች የመቅረት ማሳወቂያ ያገኛሉ",
    disconnect: "ቦቱን አቋርጥ", disconnecting: "በማቋረጥ ላይ...",
    connectDesc: "ትምህርት ቤትዎን ለማገናኘት ከ BotFather የተገኘውን የቦት ቶከን ይለጥፉ",
    beforeYouStart: "ከመጀመርዎ በፊት",
    requirement: "ከቴሌግራም (BotFather) የቦት ቶከን ያስፈልግዎታል። ቴሌግራም ይህን የትምህርት ቤት አገልጋይ በኢንተርኔት በ HTTPS ማግኘት አለበት። አገልጋዩ በአካባቢ ኔትወርክ ብቻ ከሆነ ቴሌግራም የወላጆችን መልእክት ማድረስ አይችልም።",
    step1: "ቴሌግራም ከፍተው @BotFather ይፈልጉ",
    step2: "/newbot ላኩና መመሪያውን ይከተሉ",
    step3: "የ HTTP API ቶከኑን ይቅዱ (123456:ABC-DEF... ይመስላል)",
    step4: "ከታች ይለጥፉና Connect ይጫኑ",
    tokenPlaceholder: "ከ BotFather የተገኘውን የቦት ቶከን ያስገቡ",
    connect: "አገናኝ", connecting: "በማገናኘት ላይ...",
    howItWorks: "እንዴት እንደሚሰራ", howItWorksDesc: "ተማሪ እንደቀረ ሲመዘገብ ምን ይሆናል",
    linkNote: "ቦቱ ከተገናኘ በኋላ እያንዳንዱ ወላጅ የቴሌግራም መለያውን ከወላጅ ፖርታል አንድ ጊዜ ያገናኛል። ወላጁ Connect Telegram ይጫናል፣ ቴሌግራም ይከፈታል፣ Start ይጫናል። መለያው በራስ-ሰር ይገናኛል።",
    absentGets: "ተማሪ እንደቀረ ሲመዘገብ እያንዳንዱ የተገናኘ ወላጅ ያገኛል፦",
    inApp: "በመተግበሪያ ውስጥ ማሳወቂያ (ሁልጊዜ)",
    telegramMsg: "የቴሌግራም መልእክት (ወላጁ ቴሌግራም አገናኝቶ ካበራ)",
    email: "ኢሜይል (ወላጁ ኢሜይል ካበራ)",
    outageNote: "የቴሌግራም መቋረጥ የመገኘት መመዝገብን አያቆምም። ያልተሳኩ መልእክቶች በአገልጋዩ መዝገብ ይጻፋሉ፤ እዚህ አይታዩም።",
    smsNote: "SMS እስካሁን አልተገኘም፤ ለቀጣይ ስሪት ታቅዷል።",
    disconnectTitle: "የቴሌግራም ቦት ይቋረጥ?",
    disconnectDesc: "በዚህ ቦት የተገናኙ ወላጆች ወዲያውኑ በቴሌግራም የመቅረት ማሳወቂያ ማግኘት ያቆማሉ። በመተግበሪያ ውስጥ ማሳወቂያዎች ግን ይቀጥላሉ፤ አዲስ ቦት ከተገናኘ በኋላ ወላጆች እንደገና ሊገናኙ ይችላሉ።",
    disconnectConfirm: "ቦቱን አቋርጥ",
    botStatus: "የቦት ሁኔታ", active: "ንቁ", disconnectedStatus: "ተቋርጧል",
    connectedBot: "የተገናኘ ቦት", botName: "የቦት ስም", botUsername: "የቦት ተጠቃሚ ስም",
    parentNote: "ወላጆች ከወላጅ ፖርታል (Connect Telegram አዝራር) ራሳቸውን ያገናኛሉ። በቴሌግራም ውስጥ የይለፍ ቃል አይተይቡም። ከእርስዎ ምንም ተጨማሪ አያስፈልግም።",
    connectBotTitle: "ቦት አገናኝ",
  },
  om: {
    title: "Bot Telegram", description: "Beeksisa hafuu maatii mana barnoota keessan bot Telegram isaatiin ergaa",
    needToken: "Maaloo token bot galchaa", connected: "Botni milkaa'inaan walqunnamteera",
    connectFailed: "Bota walqunnamsiisuu hin dandeenye", disconnected: "Botni cita'eera",
    disconnectFailed: "Bota cituu hin dandeenye",
    connectedAs: "@{bot} dhaan walqunnamteera", unknown: "Hin beekamu",
    noBot: "Ammaaf botni hin walqunnamne. Hanga isin walqunnamsiistanitti maatiin beeksisa Telegram hin argatan.",
    parentsDesc: "Maatii herrega Telegram isaanii bot kana waliin walqunnamsiisan beeksisa hafuu argatu",
    disconnect: "Bota cufi", disconnecting: "Caa jira...",
    connectDesc: "Mana barnootaa keessan walqunnamsiisuuf token bot BotFather irraa argame maxxansaa",
    beforeYouStart: "Duraa jalqabuun",
    requirement: "Token bot Telegram (BotFather) irraa barbaachisa. Telegramn seervara mana barnootaa kana intarneetiin HTTPS dhaan dhaqqabuu qaba. Seervarri neetworkii naannoo qofa yoo ta'e Telegram ergaa maatii dabarsuu hin danda'u.",
    step1: "Telegram baniitii @BotFather barbaadi",
    step2: "/newbot ergiitii qajeelfama hordofi",
    step3: "Token HTTP API garagalchi (123456:ABC-DEF... fakkaata)",
    step4: "Gadii maxxansiitii Connect tuqi",
    tokenPlaceholder: "Token bot BotFather irraa argame galchi",
    connect: "Walqunnamsiisi", connecting: "Walqunnamsiisaa jira...",
    howItWorks: "Akkamitti Hojjeta", howItWorksDesc: "Barataan hafe jedhamee yeroo galmeeffamu maal ta'a",
    linkNote: "Botni erga walqunnamtee booda maatiin tokkoon tokkoon isaa herrega Telegram isaa portal maatii irraa al tokko walqunnamsiisa. Maatiin Connect Telegram tuqa, Telegram ni bana, Start tuqu. Herregni ofiin walqunnama.",
    absentGets: "Barataan hafe jedhamee yeroo galmeeffamu maatiin walqunnamte hundi argata:",
    inApp: "Beeksisa app keessatti (yeroo hunda)",
    telegramMsg: "Ergaa Telegram (maatiin Telegram walqunnamsiisee bannee yoo jiraate qofa)",
    email: "Imeelii (maatiin imeelii bannee yoo jiraate qofa)",
    outageNote: "Cituun Telegram galmeessuu argamuu hin dhaabsisu. Ergaawwan hin milkoofne galmee seervaraa keessatti barreeffamu; asitti hin mul'atan.",
    smsNote: "SMS ammaaf hin jiru; fooyya'insa dhufuuf karoorfameera.",
    disconnectTitle: "Bot Telegram cituu?",
    disconnectDesc: "Maatiin bot kanaan walqunnamte battalumatti Telegram irratti beeksisa hafuu argachuu dhaaba. Beeksisni app keessatti itti fufa; bot haaraan erga walqunnamtee booda maatiin irra deebi'ii walqunnamuu danda'u.",
    disconnectConfirm: "Bota cufi",
    botStatus: "Haala Bot", active: "Socho'aa", disconnectedStatus: "Cita'eera",
    connectedBot: "Bot Walqunnamte", botName: "Maqaa Bot", botUsername: "Maqaa Fayyadamaa Bot",
    parentNote: "Maatiin portal maatii irraa (Connect Telegram tuqaa) ofiin walqunnamsisa. Jecha darbii Telegram keessatti hin barreessan. Isin irraa kan biraa hin barbaachisu.",
    connectBotTitle: "Bota Walqunnamsiisi",
  },
  ti: {
    title: "ቦት ቴለግራም", description: "ብናይ ቤት ትምህርትኹም ቦት ቴለግራም ናብ ወላዲታት ምልክታ ዘይመጹ ስደዱ",
    needToken: "በጃኹም ቶከን ቦት ኣእትዉ", connected: "ቦት ብዕውት ተራኺቡ",
    connectFailed: "ቦት ምራኽብ ኣይተዓወተን", disconnected: "ቦት ተበቲኹ",
    disconnectFailed: "ቦት ምብታኽ ኣይተዓወተን",
    connectedAs: "ከም @{bot} ተራኺቡ", unknown: "ዘይፍለጥ",
    noBot: "ክሳብ ሕጂ ቦት ኣይተራኺቡን። ቦት ክትራኽቡ ክሳብ እትግብኡ ወላዲታት ምልክታ ቴለግራም ኣይቕበሉን።",
    parentsDesc: "ኣካውንቶም ቴለግራም ነዚ ቦት ዘራኽቡ ወላዲታት ምልክታ ዘይመጹ ይቕበሉ",
    disconnect: "ቦት በትኹ", disconnecting: "ይበትኽ ኣሎ...",
    connectDesc: "ቤት ትምህርትኹም ንምራኽብ ካብ BotFather ዝረኣኹሞ ቶከን ቦት ለጥፉ",
    beforeYouStart: "ቅድሚ ምጅማርኩም",
    requirement: "ካብ ቴለግራም (BotFather) ቶከን ቦት የድለየኩም። ቴለግራም ነዚ ሰርቨር ቤት ትምህርቲ ብኢንተርነት ብ HTTPS ክረኽቦ ኣለዎ። እቲ ሰርቨር ኣብ ውሽጣዊ ነትወርክ ጥራይ እንተኾይኑ ቴለግራም መልእኽቲ ወላዲታት ከብጽሕ ኣይክእልን።",
    step1: "ቴለግራም ከፊልኩም @BotFather ድለዩ",
    step2: "/newbot ስደዱን መምርሒታት ስዓቡን",
    step3: "ቶከን HTTP API ቅዱ (ከም 123456:ABC-DEF... ይመስል)",
    step4: "ኣብ ታሕቲ ለጥፉን Connect ጽዐሩን",
    tokenPlaceholder: "ካብ BotFather ዝረኣኹሞ ቶከን ቦት ኣእትዉ",
    connect: "ኣራኽቡ", connecting: "ይራኽብ ኣሎ...",
    howItWorks: "ከመይ ይሰርሕ", howItWorksDesc: "ተምሃራይ ዘይመጸ ክብል ምስ ተመዝገበ እንታይ ይፍጸም",
    linkNote: "ቦት ምስ ተራኺቡ ነፍሲ ወከፍ ወላዲ ኣካውንቱ ቴለግራም ካብ ፖርታል ወላዲ ሓንሳእ የራኽብ። ወላዲ Connect Telegram ይጽዕር፣ ቴለግራም ይኽፈት፣ Start ይጽዕር። ኣካውንቱ ባዕሉ ይራኽብ።",
    absentGets: "ተምሃራይ ዘይመጸ ክብል ምስ ተመዝገበ ነፍሲ ወከፍ ዝተራኽበ ወላዲ ይቕበል፦",
    inApp: "ምልክታ ኣብ ውሽጢ ኣፕ (ቀጻሊ)",
    telegramMsg: "መልእኽቲ ቴለግራም (ወላዲ ቴለግራም ኣራኺቡ ኣብሪሁ ጥራይ)",
    email: "ኢመይል (ወላዲ ኢመይል ኣብሪሁ ጥራይ)",
    outageNote: "ምብታኽ ቴለግራም ምዝጋብ ህሉውን ኣይደውን። ዘይተዓወቱ መልእኽትታት ኣብ መዝገብ ሰርቨር ይጽሓፉ፤ ኣብዚ ኣይርአዩን።",
    smsNote: "SMS ክሳብ ሕጂ የለን፤ ንዝመጽእ ልቀት ተመዲቡ ኣሎ።",
    disconnectTitle: "ቦት ቴለግራም ይበትኽ?",
    disconnectDesc: "በዚ ቦት ዝተራኽቡ ወላዲታት ብቐጥታ ኣብ ቴለግራም ምልክታ ዘይመጹ ምቕባል ይጸልሙ። ምልክታታት ኣብ ውሽጢ ኣፕ ግን ይቕጽሉ፣ ሓድሽ ቦት ምስ ተራኺቡ ወላዲታት ከም ብሓድሽ ክራኽቡ ይኽእሉ።",
    disconnectConfirm: "ቦት በትኹ",
    botStatus: "ኩነታት ቦት", active: "ንጡፍ", disconnectedStatus: "ተበቲኹ",
    connectedBot: "ዝተራኽበ ቦት", botName: "ስም ቦት", botUsername: "ስም ተጠቃሚ ቦት",
    parentNote: "ወላዲታት ካብ ፖርታል ወላዲ (ናይ Connect Telegram መግዛእቲ) ባዕሎም ይራኽቡ። ኣብ ቴለግራም ውሽጢ ፓስወርድ ኣይጽሕፉን። ካብኹም ካልእ ዝድለ የለን።",
    connectBotTitle: "ቦት ኣራኽቡ",
  },
}

export default function AdminTelegram() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [token, setToken] = useState("")

  const { data: statusData, isLoading } = useTelegramStatus()
  const statusAny = statusData as any
  const botConnected = !!(statusAny?.bot_username)
  const botInfo = {
    bot_username: statusAny?.bot_username || "",
    bot_name: statusAny?.bot_name || "",
    logo_url: statusAny?.logo_url || "",
  }

  const refreshStatus = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["telegram", "status"] })
  }, [queryClient])

  const handleConnect = async () => {
    if (!token.trim()) {
      toast({ title: t.needToken, variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      await api.post("/telegram/bot/connect", { bot_token: token.trim() })
      toast({ title: t.connected })
      setToken("")
      refreshStatus()
    } catch (err: any) {
      toast({ title: t.connectFailed, description: err?.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    try {
      await api.delete("/telegram/bot/disconnect")
      toast({ title: t.disconnected })
      refreshStatus()
    } catch (err: any) {
      toast({ title: t.disconnectFailed, description: err?.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setDisconnecting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={t.title}
        description={t.description}
      />

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2">
            <Bot className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.botStatus}</CardTitle>
            <CardDescription>
              {botConnected
                ? t.connectedAs.replace("{bot}", botInfo.bot_username || botInfo.bot_name || t.unknown)
                : t.noBot}
            </CardDescription>
          </div>
          {botConnected ? (
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              <span className="text-sm text-green-600 font-medium">{t.active}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-500" />
              <span className="text-sm text-red-600 font-medium">{t.disconnectedStatus}</span>
            </div>
          )}
        </CardHeader>
      </Card>

      {botConnected ? (
        <Card shadow="default">
          <CardHeader>
            <CardTitle className="text-lg">{t.connectedBot}</CardTitle>
            <CardDescription>{t.parentsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <p className="text-sm font-medium">{t.botName}</p>
                <p className="text-sm text-muted-foreground">{botInfo.bot_name || "—"}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">{t.botUsername}</p>
                <p className="text-sm text-muted-foreground">@{botInfo.bot_username || "—"}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {t.parentNote}
            </p>
            <div className="pt-4">
              <Button variant="destructive" onClick={() => setConfirmDisconnect(true)} disabled={disconnecting}>
                {disconnecting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Link2Off className="h-4 w-4 mr-2" />}
                {disconnecting ? t.disconnecting : t.disconnect}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card shadow="default">
          <CardHeader className="flex flex-row items-start gap-4">
            <div className="rounded-lg bg-primary/10 p-2">
              <MessageSquare className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-lg">{t.connectBotTitle}</CardTitle>
              <CardDescription>{t.connectDesc}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">{t.beforeYouStart}</p>
              <p>{t.requirement}</p>
            </div>
            <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
              <li>{t.step1.replace("@BotFather", "")} <strong>@BotFather</strong></li>
              <li>{t.step2}</li>
              <li>{t.step3}</li>
              <li>{t.step4}</li>
            </ol>
            <div className="flex gap-3">
              <Input
                placeholder={t.tokenPlaceholder}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="flex-1 font-mono text-sm"
              />
              <Button onClick={handleConnect} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Link2 className="h-4 w-4 mr-2" />}
                {saving ? t.connecting : t.connect}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2">
            <RefreshCw className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.howItWorks}</CardTitle>
            <CardDescription>{t.howItWorksDesc}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>{t.linkNote}</p>
          <p>{t.absentGets}</p>
          <ol className="list-decimal list-inside space-y-1">
            <li>{t.inApp}</li>
            <li>{t.telegramMsg}</li>
            <li>{t.email}</li>
          </ol>
          <p className="pt-2">{t.outageNote}</p>
          <p className="pt-2 text-xs">{t.smsNote}</p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title={t.disconnectTitle}
        description={t.disconnectDesc}
        confirmLabel={t.disconnectConfirm}
        variant="destructive"
        onConfirm={handleDisconnect}
      />
    </div>
  )
}
