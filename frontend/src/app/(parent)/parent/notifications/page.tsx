"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"
import { Bell, BellOff, Mail, MessageSquare, Smartphone, Loader2, Save, CheckCircle2 } from "lucide-react"
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
  useTelegramLinkStatus,
  useCreateTelegramLinkToken,
} from "@/hooks/queries"

const COPY = {
  en: {
    title: "Notification Preferences", description: "Choose how you want to receive notifications",
    saving: "Saving...", savePreferences: "Save Preferences",
    channelsTitle: "Notification Channels", channelsDesc: "Enable or disable notification types per channel",
    resetDefault: "Reset to Default", event: "Event",
    channels: { email: "Email", telegram: "Telegram", sms: "SMS" },
    events: { absence: "Absence Alerts", payment: "Payment Receipts", result: "Exam Results", message: "New Messages" },
    channelsNote: "In-app notifications are always on. Telegram works after you link your account to the school bot (steps below). Email works when you turn it on. SMS is coming soon and does not send messages yet.",
    connectTitle: "Connect Telegram", connectDesc: "Connect once and attendance alerts for your children arrive in Telegram",
    connected: "Connected",
    botNotReady: "Your school has not set up its Telegram bot yet. Please check back later or ask the school office.",
    step1Before: "Press", step1After: "below",
    step2Before: "Telegram opens with your school's bot. Press", step2Strong: "Start",
    step3: "Done. Your account is linked automatically. No password is needed",
    reconnect: "Reconnect Telegram", connect: "Connect Telegram",
    linkNote: "The link works only for your own children and expires after 15 minutes. Do not share the Telegram link with anyone.",
    linkStartFailed: "Could not start Telegram linking",
    saved: "Notification preferences saved", saveFailed: "Failed to save preferences",
  },
  am: {
    title: "የማሳወቂያ ምርጫዎች", description: "ማሳወቂያዎችን እንዴት መቀበል እንደሚፈልጉ ይምረጡ",
    saving: "በማስቀመጥ ላይ...", savePreferences: "ምርጫዎችን አስቀምጥ",
    channelsTitle: "የማሳወቂያ መንገዶች", channelsDesc: "ለእያንዳንዱ መንገድ የማሳወቂያ ዓይነቶችን ያብሩ ወይም ያሰናክሉ",
    resetDefault: "ወደ ነባሪ መመለስ", event: "ክስተት",
    channels: { email: "ኢሜይል", telegram: "ቴሌግራም", sms: "SMS" },
    events: { absence: "የመቅረት ማሳወቂያዎች", payment: "የክፍያ ደረሰኞች", result: "የፈተና ውጤቶች", message: "አዲስ መልእክቶች" },
    channelsNote: "በመተግበሪያው ውስጥ ያሉ ማሳወቂያዎች ሁልጊዜ በርተዋል። ቴሌግራም የሚሰራው መለያዎን ከትምህርት ቤቱ ቦት ጋር ካገናኙ በኋላ ነው (ከታች ያሉት እርምጃዎች)። ኢሜይል ሲያበሩት ይሰራል። SMS በቅርቡ ይመጣል እና እስካሁን መልእክት አይልክም።",
    connectTitle: "ቴሌግራም አገናኝ", connectDesc: "አንድ ጊዜ ያገናኙ፤ ስለ ልጆችዎ የመገኘት ማሳወቂያዎች በቴሌግራም ይደርሳሉ",
    connected: "ተገናኝቷል",
    botNotReady: "ትምህርት ቤትዎ የቴሌግራም ቦቱን እስካሁን አላዘጋጀም። እባክዎ ቆይተው ይመልከቱ ወይም የትምህርት ቤቱን ጽ/ቤት ይጠይቁ።",
    step1Before: "ከታች ያለውን", step1After: "ይጫኑ",
    step2Before: "ቴሌግራም ከትምህርት ቤትዎ ቦት ጋር ይከፈታል።", step2Strong: "ጀምር",
    step3: "ተጠናቀቀ። መለያዎ በራስ-ሰር ተገናኝቷል። የይለፍ ቃል አያስፈልግም",
    reconnect: "ቴሌግራም እንደገና አገናኝ", connect: "ቴሌግራም አገናኝ",
    linkNote: "አገናኙ የሚሰራው ለራስዎ ልጆች ብቻ ነው እና ከ15 ደቂቃ በኋላ ያበቃል። የቴሌግራም አገናኙን ለማንም አያጋሩ።",
    linkStartFailed: "የቴሌግራም አገናኝን መጀመር አልተቻለም",
    saved: "የማሳወቂያ ምርጫዎች ተቀምጠዋል", saveFailed: "ምርጫዎችን ማስቀመጥ አልተሳካም",
  },
  om: {
    title: "Filannoo Hubachiisaa", description: "Hubachiisa akkamitti fudhachuu barbaaddan filadhaa",
    saving: "Olkaa'aa jira...", savePreferences: "Filannoo Olkaa'i",
    channelsTitle: "Karaa Hubachiisaa", channelsDesc: "Gosa hubachiisaa karaa tokkoon tokkoon isaatiif dandeessisi yookaan dhaamsi",
    resetDefault: "Gara Kan Durtiitti Deebisi", event: "Ta'umsa",
    channels: { email: "Imeelii", telegram: "Telegram", sms: "SMS" },
    events: { absence: "Hubachiisawwan Hafuu", payment: "Nagaheewwan Kaffaltii", result: "Bu'aa Qormaataa", message: "Ergaawwan Haaraa" },
    channelsNote: "Hubachiisni appii keessatti yeroo hunda banamaadha. Telegram akkaunta kee botii mana barumsaa waliin erga walitti hidhattee booda hojjeta (tarkaanfiiwwan gadii). Imeeliin yoo baname hojjeta. SMS dhiyeenya kana dhufa, amma garuu ergaa hin ergu.",
    connectTitle: "Telegram Walitti Hidhi", connectDesc: "Al tokko walitti hidhi; hubachiisni argannaa ijoollee kee Telegramiin sitti dhufa",
    connected: "Walitti hidhameera",
    botNotReady: "Mana barumsaan keessan botii Telegram isaa ammaaf hin qopheessine. Maaloo booda ilaalaa yookaan waajjira mana barumsaa gaafadhaa.",
    step1Before: "Gadii jiru", step1After: "tuqi",
    step2Before: "Telegram botii mana barumsaa keessan waliin bana.", step2Strong: "Start",
    step3: "Xumurame. Akkauntiin kee ofumaan walitti hidhameera. Jecha darbii hin barbaachisu",
    reconnect: "Telegram Irra Deebi'ii Walitti Hidhi", connect: "Telegram Walitti Hidhi",
    linkNote: "Hidhannaan kun ijoollee kee qofaaf hojjeta, daqiiqaa 15 booda raawwata. Liinkii Telegram nama kamiifuu hin qoodin.",
    linkStartFailed: "Walitti hidhuu Telegram jalqabuu hin dandeenye",
    saved: "Filannoon hubachiisaa olkaa'ameera", saveFailed: "Filannoo olkaa'uu hin dandeenye",
  },
  ti: {
    title: "ምርጫታት ምልክታታት", description: "ምልክታታት ብኸመይ ክትቕበሎም ከም ትደልይ ምረጽ",
    saving: "ይዕቀብ ኣሎ...", savePreferences: "ምርጫታት ዕቀብ",
    channelsTitle: "መንገድታት ምልክታታት", channelsDesc: "ንነፍሲ ወከፍ መንገዲ ዓይነታት ምልክታታት ኣንቅሕ ወይ ኣጥፍእ",
    resetDefault: "ናብ ንቡር ተመልስ", event: "ፍጻመ",
    channels: { email: "ኢመይል", telegram: "ቴለግራም", sms: "SMS" },
    events: { absence: "ምልክታት ቀረባ", payment: "ቅብሊታት ክፍሊት", result: "ውጽኢታት ፈተና", message: "ሓደሽቲ መልእኽትታት" },
    channelsNote: "ኣብ ውሽጢ ኣፕ ዝርከቡ ምልክታታት ኩሉ ግዜ ንጡፋት እዮም። ቴለግራም ሕሳብካ ምስ ቦት ቤት ትምህርቲ ምስ ኣራኸብካዮ ይሰርሕ (ኣብ ታሕቲ ዘሎ ስጉማት)። ኢመይል ምስ ኣበርታዕካዮ ይሰርሕ። SMS ቀልጢፉ ይመጽእ እሞ ክሳብ ሕጂ መልእኽቲ ኣይልእኽን።",
    connectTitle: "ቴለግራም ኣራኽብ", connectDesc: "ሓንሳእ ኣራኽብ፡ ናይ ውሉዳትካ ምልክታት ተሓዝኦ ኣብ ቴለግራም ይበጽሓካ",
    connected: "ተራኺቡ",
    botNotReady: "ቤት ትምህርትካ ቦት ቴለግራም ክሳብ ሕጂ ኣይተዳለወን። በጃኻ ድሕሪ ግዜ ተመልከት ወይ ናይ ቤት ትምህርቲ ጽሕፈት ቤት ሕተት።",
    step1Before: "ኣብ ታሕቲ ዘሎ", step1After: "ጠውቕ",
    step2Before: "ቴለግራም ምስ ቦት ቤት ትምህርትካ ይኽፈት። ጠውቕ", step2Strong: "ጀምር",
    step3: "ተወዲኡ። ሕሳብካ ብዓስተይቲ ተራኺቡ። ቃል ምስጢር ኣየድልን",
    reconnect: "ቴለግራም እንደገና ኣራኽብ", connect: "ቴለግራም ኣራኽብ",
    linkNote: "እቲ ሊንክ ንውሉዳትካ ጥራይ እዩ ዝሰርሕ፡ ድሕሪ 15 ደቒቕ ይውዳእ። ነቲ ሊንክ ቴለግራም ንሓደ እኳ ኣይትኣካፍሎ።",
    linkStartFailed: "ምራኽባ ቴለግራም ክጅመር ኣይተኻእለን",
    saved: "ምርጫታት ምልክታታት ተዓቂቡ", saveFailed: "ምርጫታት ምዕቃብ ኣይተኻእለን",
  },
}

interface NotificationPrefs {
  email_on_absence: boolean
  email_on_payment: boolean
  email_on_result: boolean
  email_on_message: boolean
  telegram_on_absence: boolean
  telegram_on_payment: boolean
  telegram_on_result: boolean
  telegram_on_message: boolean
  sms_on_absence: boolean
  sms_on_payment: boolean
  sms_on_result: boolean
  sms_on_message: boolean
}

const DEFAULT_PREFS: NotificationPrefs = {
  email_on_absence: true,
  email_on_payment: true,
  email_on_result: true,
  email_on_message: false,
  telegram_on_absence: true,
  telegram_on_payment: false,
  telegram_on_result: true,
  telegram_on_message: true,
  sms_on_absence: false,
  sms_on_payment: false,
  sms_on_result: false,
  sms_on_message: false,
}

type Channel = "email" | "telegram" | "sms"
type EventKey = "absence" | "payment" | "result" | "message"
const CHANNELS: { key: Channel; icon: typeof Mail }[] = [
  { key: "email", icon: Mail },
  { key: "telegram", icon: MessageSquare },
  { key: "sms", icon: Smartphone },
]

const EVENTS: { key: EventKey }[] = [
  { key: "absence" },
  { key: "payment" },
  { key: "result" },
  { key: "message" },
]

export default function ParentNotifications() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: prefsData, isLoading } = useNotificationPreferences()
  const updatePrefs = useUpdateNotificationPreferences()
  const { data: linkStatus, isLoading: linkLoading } = useTelegramLinkStatus()
  const createLinkToken = useCreateTelegramLinkToken()
  const [saving, setSaving] = useState(false)

  const handleConnectTelegram = async () => {
    try {
      const { url } = await createLinkToken.mutateAsync()
      window.open(url, "_blank", "noopener,noreferrer")
    } catch (err: any) {
      toast({
        title: t.linkStartFailed,
        description: err?.response?.data?.detail || err.message,
        variant: "destructive",
      })
    }
  }
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS)

  useEffect(() => {
    if (prefsData) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPrefs((prev) => ({ ...prev, ...prefsData } as NotificationPrefs))
    }
  }, [prefsData])

  const toggle = (channel: Channel, event: EventKey) => {
    setPrefs((prev) => ({
      ...prev,
      [`${channel}_on_${event}`]: !prev[`${channel}_on_${event}` as keyof NotificationPrefs],
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await updatePrefs.mutateAsync(prefs as any)
      toast({ title: t.saved })
    } catch (err: any) {
      toast({ title: t.saveFailed, description: err?.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setSaving(false)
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
        actions={
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" /> {saving ? t.saving : t.savePreferences}
          </Button>
        }
      />

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2">
            <Bell className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.channelsTitle}</CardTitle>
            <CardDescription>{t.channelsDesc}</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => setPrefs(DEFAULT_PREFS)}>
            <BellOff className="h-4 w-4 mr-2" /> {t.resetDefault}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 pr-4 font-medium">{t.event}</th>
                  {CHANNELS.map((ch: any) => {
                    const Icon = ch.icon
                    return (
                      <th key={ch.key} className="text-center py-3 px-4 font-medium">
                        <div className="flex items-center justify-center gap-1">
                          <Icon className="h-4 w-4" />
                          <span className="hidden sm:inline">{t.channels[ch.key as Channel]}</span>
                        </div>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {EVENTS.map((ev: any) => (
                  <tr key={ev.key} className="border-b last:border-0">
                    <td className="py-3 pr-4">{t.events[ev.key as EventKey]}</td>
                    {CHANNELS.map((ch: any) => {
                      const key = `${ch.key}_on_${ev.key}` as keyof NotificationPrefs
                      const enabled = prefs[key]
                      return (
                        <td key={ch.key} className="text-center py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggle(ch.key, ev.key)}
                            className={`inline-flex items-center justify-center w-10 h-6 rounded-full transition-colors ${
                              enabled ? "bg-primary" : "bg-muted"
                            }`}
                          >
                            <span
                              className={`inline-block w-4 h-4 rounded-full bg-white transition-transform ${
                                enabled ? "translate-x-2" : "-translate-x-2"
                              }`}
                            />
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            {t.channelsNote}
          </p>
        </CardContent>
      </Card>

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2">
            <MessageSquare className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">{t.connectTitle}</CardTitle>
            <CardDescription>{t.connectDesc}</CardDescription>
          </div>
          {linkStatus?.linked ? (
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              <span className="text-sm text-green-600 font-medium">{t.connected}</span>
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          {!linkLoading && linkStatus && !linkStatus.bot_available ? (
            <p>{t.botNotReady}</p>
          ) : (
            <ol className="list-decimal list-inside space-y-1">
              <li>{t.step1Before} <strong>{t.connect}</strong> {t.step1After}</li>
              <li>{t.step2Before} <strong>{t.step2Strong}</strong></li>
              <li>{t.step3}</li>
            </ol>
          )}
          <div>
            <Button
              onClick={handleConnectTelegram}
              disabled={createLinkToken.isPending || linkLoading || !linkStatus?.bot_available}
            >
              {createLinkToken.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <MessageSquare className="h-4 w-4 mr-2" />
              )}
              {linkStatus?.linked ? t.reconnect : t.connect}
            </Button>
          </div>
          <p className="text-xs">
            {t.linkNote}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
