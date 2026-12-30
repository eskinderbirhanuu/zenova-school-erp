"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Globe, Lock, Bell, Database, Save } from "lucide-react"
import { toast } from "@/hooks/use-toast"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    tabGeneral: "General", tabSecurity: "Security", tabNotifications: "Notifications", tabData: "Data",
    title: "System Settings", description: "Configure global system preferences",
    settings: "{tab} Settings", settingsDesc: "Configure {tab} preferences for the platform",
    systemName: "System Name", timezone: "Timezone", defaultLanguage: "Default Language",
    maintenance: "Maintenance Mode", enabled: "Enabled", disabled: "Disabled",
    minPassword: "Min Password Length", sessionTimeout: "Session Timeout (minutes)",
    maxLogin: "Max Login Attempts", twoFactor: "Two-Factor Authentication",
    smtpHost: "SMTP Host", smtpPort: "SMTP Port", fromEmail: "From Email",
    smtpUser: "SMTP Username", smtpPassword: "SMTP Password",
    backupFrequency: "Backup Frequency", logRetention: "Log Retention (days)",
    maxUpload: "Max Upload Size (MB)",
    hourly: "Hourly", daily: "Daily", weekly: "Weekly", monthly: "Monthly",
    saved: "Settings saved", generalSaved: "General settings updated successfully.",
    securitySaved: "Security settings updated successfully.",
    notifSaved: "Notification settings updated successfully.",
    dataSaved: "Data settings updated successfully.",
    saveGeneral: "Save General Settings", saveSecurity: "Save Security Settings",
    saveNotif: "Save Notification Settings", saveData: "Save Data Settings",
  },
  am: {
    tabGeneral: "አጠቃላይ", tabSecurity: "ደህንነት", tabNotifications: "ማሳወቂያዎች", tabData: "ውሂብ",
    title: "የስርዓት ቅንብሮች", description: "የጋራ የስርዓት ምርጫዎችን ያዋቅሩ",
    settings: "የ{tab} ቅንብሮች", settingsDesc: "ለመድረኩ የ{tab} ምርጫዎችን ያዋቅሩ",
    systemName: "የስርዓት ስም", timezone: "የሰዓት ክልል", defaultLanguage: "ነባሪ ቋንቋ",
    maintenance: "የጥገና ሁኔታ", enabled: "በርቷል", disabled: "ጠፍቷል",
    minPassword: "አነስተኛ የይለፍ ቃል ርዝመት", sessionTimeout: "የክፍለ ጊዜ ጊዜ ማለፊያ (ደቂቃ)",
    maxLogin: "ከፍተኛ የመግቢያ ሙከራዎች", twoFactor: "ባለሁለት ደረጃ ማረጋገጫ",
    smtpHost: "የ SMTP አስተናጋጅ", smtpPort: "የ SMTP ፖርት", fromEmail: "የላኪ ኢሜይል",
    smtpUser: "የ SMTP ተጠቃሚ ስም", smtpPassword: "የ SMTP የይለፍ ቃል",
    backupFrequency: "የምትኬ ድግግሞሽ", logRetention: "የመዝገብ ማቆያ (ቀናት)",
    maxUpload: "ከፍተኛ የመጫኛ መጠን (MB)",
    hourly: "በየሰዓቱ", daily: "በየቀኑ", weekly: "በየሳምንቱ", monthly: "በየወሩ",
    saved: "ቅንብሮች ተቀምጠዋል", generalSaved: "አጠቃላይ ቅንብሮች ተዘምነዋል።",
    securitySaved: "የደህንነት ቅንብሮች ተዘምነዋል።",
    notifSaved: "የማሳወቂያ ቅንብሮች ተዘምነዋል።",
    dataSaved: "የውሂብ ቅንብሮች ተዘምነዋል።",
    saveGeneral: "አጠቃላይ ቅንብሮችን አስቀምጥ", saveSecurity: "የደህንነት ቅንብሮችን አስቀምጥ",
    saveNotif: "የማሳወቂያ ቅንብሮችን አስቀምጥ", saveData: "የውሂብ ቅንብሮችን አስቀምጥ",
  },
  om: {
    tabGeneral: "Waliigalaa", tabSecurity: "Nageenya", tabNotifications: "Beeksisawwan", tabData: "Deetaa",
    title: "Qindaa'ina Sirnaa", description: "Filannoo sirnaa waliigalaa qindeessaa",
    settings: "Qindaa'ina {tab}", settingsDesc: "Filannoo {tab} poolatformiif qindeessaa",
    systemName: "Maqaa Sirnaa", timezone: "Naannoo Yeroo", defaultLanguage: "Afaan Durtii",
    maintenance: "Haala Suphaa", enabled: "Banaa jira", disabled: "Cufaa jira",
    minPassword: "Dheerina Jecha Darbii Xiqqaa", sessionTimeout: "Yeroo Yeroo Darbuu (daqiiqaa)",
    maxLogin: "Yaaliwwan Seensaa Olaanaa", twoFactor: "Mirkaneessa Sadarkaa Lamaa",
    smtpHost: "Host SMTP", smtpPort: "Port SMTP", fromEmail: "Imeelii Ergaa",
    smtpUser: "Maqaa Fayyadamaa SMTP", smtpPassword: "Jecha Darbii SMTP",
    backupFrequency: "Yeroo Mirkaneessaa Kuusaa", logRetention: "Turuu Galmee (guyyoota)",
    maxUpload: "Guddina Olkaa'umsaa Olaanaa (MB)",
    hourly: "Sa'aataan", daily: "Guyyaadhaan", weekly: "Torbaniin", monthly: "Ji'aan",
    saved: "Qindaa'inni olkaa'ameera", generalSaved: "Qindaa'inni waliigalaa haaromfameera.",
    securitySaved: "Qindaa'inni nageenyaa haaromfameera.",
    notifSaved: "Qindaa'inni beeksisaa haaromfameera.",
    dataSaved: "Qindaa'inni deetaa haaromfameera.",
    saveGeneral: "Qindaa'ina Waliigalaa Olkaa'i", saveSecurity: "Qindaa'ina Nageenyaa Olkaa'i",
    saveNotif: "Qindaa'ina Beeksisaa Olkaa'i", saveData: "Qindaa'ina Deetaa Olkaa'i",
  },
  ti: {
    tabGeneral: "ጠቕላላ", tabSecurity: "ድሕነት", tabNotifications: "ማሳወቂያታት", tabData: "ዳታ",
    title: "ቅጥዒታት ስርዓን", description: "ዓለማዊ ምርጫታት ስርዓን ኣዋቅር",
    settings: "ቅጥዒታት {tab}", settingsDesc: "ንመድረኽ ምርጫታት {tab} ኣዋቅር",
    systemName: "ስም ስርዓን", timezone: "ክልል ሰዓት", defaultLanguage: "ንቡር ቋንቋ",
    maintenance: "ኩነታት ጥገና", enabled: "ተኸፊቱ", disabled: "ተዓጽዩ",
    minPassword: "ትሑት ንውሓት መሕለፊ ቃል", sessionTimeout: "ውዕል ክፍለ-ግዜ (ደቒቕ)",
    maxLogin: "ዝለዓለ ፈተነታት እቶት", twoFactor: "ክልተ-ዓቕሚ መረጋገጺ",
    smtpHost: "ኣስተናጋጅ SMTP", smtpPort: "ወደብ SMTP", fromEmail: "ኢመይል መላኢ",
    smtpUser: "ስም ተጠቃሚ SMTP", smtpPassword: "መሕለፊ ቃል SMTP",
    backupFrequency: "ድግግሞሽ ቅዳሕ", logRetention: "ምሕዛእ መዝገብ (መዓልታት)",
    maxUpload: "ዝለዓለ ዓቐን ጽዓን (MB)",
    hourly: "ብሰዓት", daily: "ብመዓልቲ", weekly: "ብሰሙን", monthly: "ብወርሒ",
    saved: "ቅጥዒታት ተዓቂቡ", generalSaved: "ጠቕላላ ቅጥዒታት ብዓወት ተሓዲሱ።",
    securitySaved: "ቅጥዒታት ድሕነት ብዓወት ተሓዲሱ።",
    notifSaved: "ቅጥዒታት ማሳወቂያ ብዓወት ተሓዲሱ።",
    dataSaved: "ቅጥዒታት ዳታ ብዓወት ተሓዲሱ።",
    saveGeneral: "ጠቕላላ ቅጥዒታት ኣቕምጥ", saveSecurity: "ቅጥዒታት ድሕነት ኣቕምጥ",
    saveNotif: "ቅጥዒታት ማሳወቂያ ኣቕምጥ", saveData: "ቅጥዒታት ዳታ ኣቕምጥ",
  },
}

const tabs = ["General", "Security", "Notifications", "Data"]

export default function SuperAdminSettings() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const tabLabel = (tab: string) =>
    ({ General: t.tabGeneral, Security: t.tabSecurity, Notifications: t.tabNotifications, Data: t.tabData } as Record<string, string>)[tab] ?? tab
  const [activeTab, setActiveTab] = useState("General")

  const [general, setGeneral] = useState({ systemName: "ZENOVA", timezone: "UTC", defaultLanguage: "English", maintenanceMode: false })
  const [security, setSecurity] = useState({ minPasswordLength: "8", sessionTimeout: "60", maxLoginAttempts: "5", twoFactor: true })
  const [notifications, setNotifications] = useState({ smtpHost: "smtp.zenova.com", smtpPort: "587", fromEmail: "noreply@zenova.com", smtpUser: "", smtpPass: "" })
  const [data, setData] = useState({ backupFrequency: "Daily", logRetention: "90", maxUploadSize: "50" })

  const renderTab = () => {
    switch (activeTab) {
      case "General":
        return (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="sys-name">{t.systemName}</Label>
                <Input id="sys-name" value={general.systemName} onChange={(e) => setGeneral({ ...general, systemName: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sys-timezone">{t.timezone}</Label>
                <select id="sys-timezone" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={general.timezone} onChange={(e) => setGeneral({ ...general, timezone: e.target.value })}>
                  <option>UTC</option>
                  <option>America/New_York</option>
                  <option>America/Chicago</option>
                  <option>America/Denver</option>
                  <option>America/Los_Angeles</option>
                  <option>Europe/London</option>
                  <option>Asia/Tokyo</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sys-language">{t.defaultLanguage}</Label>
                <select id="sys-language" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={general.defaultLanguage} onChange={(e) => setGeneral({ ...general, defaultLanguage: e.target.value })}>
                  <option>English</option>
                  <option>Spanish</option>
                  <option>French</option>
                  <option>German</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label id="sys-maintenance">{t.maintenance}</Label>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    aria-labelledby="sys-maintenance"
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${general.maintenanceMode ? "bg-primary" : "bg-input"}`}
                    onClick={() => setGeneral({ ...general, maintenanceMode: !general.maintenanceMode })}
                  >
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${general.maintenanceMode ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                  <span className="text-sm text-muted-foreground">{general.maintenanceMode ? t.enabled : t.disabled}</span>
                </div>
              </div>
            </div>
            <Button onClick={() => toast({ title: t.saved, description: t.generalSaved })}><Save className="h-4 w-4" /> {t.saveGeneral}</Button>
          </div>
        )
      case "Security":
        return (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="sec-min-password">{t.minPassword}</Label>
                <Input id="sec-min-password" type="number" value={security.minPasswordLength} onChange={(e) => setSecurity({ ...security, minPasswordLength: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sec-session-timeout">{t.sessionTimeout}</Label>
                <Input id="sec-session-timeout" type="number" value={security.sessionTimeout} onChange={(e) => setSecurity({ ...security, sessionTimeout: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sec-max-login-attempts">{t.maxLogin}</Label>
                <Input id="sec-max-login-attempts" type="number" value={security.maxLoginAttempts} onChange={(e) => setSecurity({ ...security, maxLoginAttempts: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label id="sec-two-factor">{t.twoFactor}</Label>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    aria-labelledby="sec-two-factor"
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${security.twoFactor ? "bg-primary" : "bg-input"}`}
                    onClick={() => setSecurity({ ...security, twoFactor: !security.twoFactor })}
                  >
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${security.twoFactor ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                  <span className="text-sm text-muted-foreground">{security.twoFactor ? t.enabled : t.disabled}</span>
                </div>
              </div>
            </div>
            <Button onClick={() => toast({ title: t.saved, description: t.securitySaved })}><Save className="h-4 w-4" /> {t.saveSecurity}</Button>
          </div>
        )
      case "Notifications":
        return (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="notif-smtp-host">{t.smtpHost}</Label>
                <Input id="notif-smtp-host" value={notifications.smtpHost} onChange={(e) => setNotifications({ ...notifications, smtpHost: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notif-smtp-port">{t.smtpPort}</Label>
                <Input id="notif-smtp-port" value={notifications.smtpPort} onChange={(e) => setNotifications({ ...notifications, smtpPort: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notif-from-email">{t.fromEmail}</Label>
                <Input id="notif-from-email" type="email" value={notifications.fromEmail} onChange={(e) => setNotifications({ ...notifications, fromEmail: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notif-smtp-user">{t.smtpUser}</Label>
                <Input id="notif-smtp-user" value={notifications.smtpUser} onChange={(e) => setNotifications({ ...notifications, smtpUser: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notif-smtp-password">{t.smtpPassword}</Label>
                <Input id="notif-smtp-password" type="password" value={notifications.smtpPass} onChange={(e) => setNotifications({ ...notifications, smtpPass: e.target.value })} />
              </div>
            </div>
            <Button onClick={() => toast({ title: t.saved, description: t.notifSaved })}><Save className="h-4 w-4" /> {t.saveNotif}</Button>
          </div>
        )
      case "Data":
        return (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="data-backup-frequency">{t.backupFrequency}</Label>
                <select id="data-backup-frequency" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={data.backupFrequency} onChange={(e) => setData({ ...data, backupFrequency: e.target.value })}>
                  <option>{t.hourly}</option>
                  <option>{t.daily}</option>
                  <option>{t.weekly}</option>
                  <option>{t.monthly}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="data-log-retention">{t.logRetention}</Label>
                <Input id="data-log-retention" type="number" value={data.logRetention} onChange={(e) => setData({ ...data, logRetention: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="data-max-upload">{t.maxUpload}</Label>
                <Input id="data-max-upload" type="number" value={data.maxUploadSize} onChange={(e) => setData({ ...data, maxUploadSize: e.target.value })} />
              </div>
            </div>
            <Button onClick={() => toast({ title: t.saved, description: t.dataSaved })}><Save className="h-4 w-4" /> {t.saveData}</Button>
          </div>
        )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} description={t.description} />
      <Card>
        <CardContent className="p-0">
          <div className="flex border-b">
            {tabs.map((tab: any) => (
              <button
                key={tab}
                className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                onClick={() => setActiveTab(tab)}
              >
                <span className="flex items-center gap-2">
                  {tab === "General" && <Globe className="h-4 w-4" />}
                  {tab === "Security" && <Lock className="h-4 w-4" />}
                  {tab === "Notifications" && <Bell className="h-4 w-4" />}
                  {tab === "Data" && <Database className="h-4 w-4" />}
                  {tabLabel(tab)}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t.settings.replace("{tab}", tabLabel(activeTab))}</CardTitle>
          <CardDescription>{t.settingsDesc.replace("{tab}", tabLabel(activeTab))}</CardDescription>
        </CardHeader>
        <CardContent>
          {renderTab()}
        </CardContent>
      </Card>
    </div>
  )
}
