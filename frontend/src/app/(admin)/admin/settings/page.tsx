"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import api from "@/services/api"
import { useInstallerWhoami, useSettings } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { Save, Bell, Lock, Calendar, Globe, Server, CheckCircle2, AlertCircle, Loader2, ArrowRight, Sparkles } from "lucide-react"
import { PasskeyManager } from "@/components/auth/passkey-manager"
import { AppearanceSettings } from "@/components/layout/appearance-settings"
import { BackupCard } from "@/components/admin/backup-card"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    heading: "System Settings",
    subheading: "Configure school-wide preferences and policies",
    saving: "Saving...",
    saveChanges: "Save Changes",
    appearance: "Appearance",
    appearanceDesc: "Pick a theme for your account. Applies instantly, saved on this device.",
    vpsConnection: "VPS Connection",
    vpsConnectedDesc: "Your server is connected to a VPS. Data sync is active.",
    vpsConnectDesc: "Connect your local server to a VPS for remote access and backup.",
    connected: "Connected",
    syncEnabled: "Sync enabled at {url}",
    vpsUrl: "VPS URL",
    schoolId: "School ID",
    mainLicense: "Main License",
    connecting: "Connecting...",
    connectVps: "Connect VPS",
    vpsConnectedToast: "VPS Connected",
    connectionFailed: "Connection failed",
    settingsSaved: "Settings saved",
    saveFailed: "Failed to save",
    academicTitle: "Academic Settings",
    academicDesc: "Term dates, grading scale, and academic year configuration",
    currentAcademicYear: "Current Academic Year",
    termStartDate: "Term Start Date",
    termEndDate: "Term End Date",
    gradingScale: "Grading Scale",
    passingGrade: "Passing Grade",
    communicationTitle: "Communication",
    communicationDesc: "School notification and alert preferences",
    defaultLanguage: "Default Language",
    notificationEmail: "Notification Email",
    smsProvider: "SMS Provider",
    enableEmailNotifications: "Enable Email Notifications",
    enableSmsAlerts: "Enable SMS Alerts",
    accessControlTitle: "Access Control",
    accessControlDesc: "Role permissions and security policies",
    allowSelfRegistration: "Allow Self-Registration",
    requireParentApproval: "Require Parent Approval",
    sessionTimeout: "Session Timeout (minutes)",
    maxLoginAttempts: "Max Login Attempts",
    twoFactorAuth: "Two-Factor Auth",
    systemTitle: "System Preferences",
    systemDesc: "Regional and system-wide configuration",
    timezone: "Timezone",
    dateFormat: "Date Format",
    currency: "Currency",
    weekStartDay: "Week Start Day",
  },
  am: {
    heading: "የስርዓት ቅንብሮች",
    subheading: "የትምህርት ቤት አጠቃላይ ምርጫዎችን እና ፖሊሲዎችን ያዋቅሩ",
    saving: "በማስቀመጥ ላይ...",
    saveChanges: "ለውጦችን አስቀምጥ",
    appearance: "አቀራረብ",
    appearanceDesc: "ለመለያዎ ገጽታ ይምረጡ። ወዲያውኑ ይተገበራል፣ በዚህ መሣሪያ ይቀመጣል።",
    vpsConnection: "የVPS ግንኙነት",
    vpsConnectedDesc: "ሰርቨርዎ ከVPS ጋር ተገናኝቷል። የመረጃ ማመሳሰል እየሰራ ነው።",
    vpsConnectDesc: "ለርቀት መዳረሻ እና ምትኬ አካባቢያዊ ሰርቨርዎን ከVPS ጋር ያገናኙ።",
    connected: "ተገናኝቷል",
    syncEnabled: "ማመሳሰል በ{url} ተጽዕኖ ላይ ነው",
    vpsUrl: "የVPS አድራሻ",
    schoolId: "የትምህርት ቤት መለያ",
    mainLicense: "ዋና ፈቃድ",
    connecting: "በመገናኘት ላይ...",
    connectVps: "VPS አገናኝ",
    vpsConnectedToast: "VPS ተገናኝቷል",
    connectionFailed: "ግንኙነት አልተሳካም",
    settingsSaved: "ቅንብሮች ተቀምጠዋል",
    saveFailed: "ማስቀመጥ አልተሳካም",
    academicTitle: "የትምህርት ቅንብሮች",
    academicDesc: "የወር ቀናት፣ የውጤት መለኪያ እና የትምህርት ዓመት ውቅር",
    currentAcademicYear: "የአሁኑ የትምህርት ዓመት",
    termStartDate: "የወሩ መጀመሪያ ቀን",
    termEndDate: "የወሩ መጨረሻ ቀን",
    gradingScale: "የውጤት መለኪያ",
    passingGrade: "የማለፊያ ውጤት",
    communicationTitle: "ግንኙነት",
    communicationDesc: "የትምህርት ቤት ማሳወቂያ እና ማንቂያ ምርጫዎች",
    defaultLanguage: "ነባሪ ቋንቋ",
    notificationEmail: "የማሳወቂያ ኢሜይል",
    smsProvider: "የSMS አገልግሎት ሰጪ",
    enableEmailNotifications: "የኢሜይል ማሳወቂያዎችን አንቃ",
    enableSmsAlerts: "የSMS ማንቂያዎችን አንቃ",
    accessControlTitle: "የመዳረሻ ቁጥጥር",
    accessControlDesc: "የሚና ፈቃዶች እና የደህንነት ፖሊሲዎች",
    allowSelfRegistration: "ራስን መመዝገብ ፍቀድ",
    requireParentApproval: "የወላጅ ማጽደቅ ይፈልጋል",
    sessionTimeout: "የክፍለ ጊዜ ማብቂያ (በደቂቃ)",
    maxLoginAttempts: "ከፍተኛ የመግባት ሙከራዎች",
    twoFactorAuth: "ሁለት-ደረጃ ማረጋገጥ",
    systemTitle: "የስርዓት ምርጫዎች",
    systemDesc: "የአካባቢ እና አጠቃላይ ስርዓት ውቅር",
    timezone: "የሰዓት አካባቢ",
    dateFormat: "የቀን ቅርጸት",
    currency: "ገንዘብ",
    weekStartDay: "የሳምንት መጀመሪያ ቀን",
  },
  om: {
    heading: "Qindaa'ina Sirnaa",
    subheading: "Filannoo fi imaammata mana barumsaa guutuu qindeessi",
    saving: "Olkaa'aa jira...",
    saveChanges: "Jijjiirama Olkaa'i",
    appearance: "Bifa",
    appearanceDesc: "Herrega kee bifa filadhu. Battalumatti hojii irra oola, meeshaa kana irratti olkaa'ama.",
    vpsConnection: "Quunnamtii VPS",
    vpsConnectedDesc: "Sarvariin kee VPS waliin walitti hidhameera. Walmadaalchisaan daataa hojii irra jira.",
    vpsConnectDesc: "Argannaa fagoo fi kuusaaf sarvariin naannoo kee VPS waliin walitti hidhi.",
    connected: "Walitti hidhameera",
    syncEnabled: "Walmadaalchisaan {url} irratti dandeessifameera",
    vpsUrl: "Teessoo VPS",
    schoolId: "Eenyummeessa Mana Barumsaa",
    mainLicense: "Eeyyama Guddaa",
    connecting: "Walqunnachaa jira...",
    connectVps: "VPS Walqunnamsiisi",
    vpsConnectedToast: "VPS Walitti Hidhameera",
    connectionFailed: "Quunnamtiin hin milkoofne",
    settingsSaved: "Qindaa'inni olkaa'ameera",
    saveFailed: "Olkaa'uun hin milkoofne",
    academicTitle: "Qindaa'ina Barnootaa",
    academicDesc: "Guyyoota yeroo, maatee qabxiiwwanii fi qindaa'ina waggaa barnootaa",
    currentAcademicYear: "Waggaa Barnootaa Ammaa",
    termStartDate: "Guyyaa Jalqaba Yeroo",
    termEndDate: "Guyyaa Xumura Yeroo",
    gradingScale: "Maatee Qabxiiwwanii",
    passingGrade: "Qabxii Darbaa",
    communicationTitle: "Quunnamtii",
    communicationDesc: "Filannoo hubachiisaa fi akeekkachiisaa mana barumsaa",
    defaultLanguage: "Afaan Durtii",
    notificationEmail: "Imeelii Hubachiisaa",
    smsProvider: "Keennaa SMS",
    enableEmailNotifications: "Hubachiisaa Imeelii Dandeessisi",
    enableSmsAlerts: "Akeekkachiisaa SMS Dandeessisi",
    accessControlTitle: "To'annoo Argannaa",
    accessControlDesc: "Eeyyama gahee fi imaammata nageenyaa",
    allowSelfRegistration: "Of Galmeessuu Hayyami",
    requireParentApproval: "Mirkaneessa Maatii Barbaadi",
    sessionTimeout: "Yeroo Xumura Kutaa (daqiiqaa)",
    maxLoginAttempts: "Baay'ina Yaalii Seenii Ol'aanaa",
    twoFactorAuth: "Mirkaneessa Kutaa Lamaa",
    systemTitle: "Filannoo Sirnaa",
    systemDesc: "Qindaa'ina naannoo fi sirna guutuu",
    timezone: "Naannoo Yeroo",
    dateFormat: "Bifa Guyyaa",
    currency: "Maallaqa",
    weekStartDay: "Guyyaa Jalqaba Torbanii",
  },
  ti: {
    heading: "ቅንብራት ስርዓት",
    subheading: "ምርጫታትን ፖሊሲታትን ናይ ምሉእ ቤት ትምህርቲ ኣዋቕሩ",
    saving: "ይቕመጥ ኣሎ...",
    saveChanges: "ለውጥታት ኣቐምጥ",
    appearance: "ትርኢት",
    appearanceDesc: "ንኣካውንትኹም ሽፋን ገጽ ምረጹ። ብቕጽበት ይትግበር፣ ኣብዚ መሳርሒ ይቕመጥ።",
    vpsConnection: "ምትእስሳር VPS",
    vpsConnectedDesc: "ሰርቨርኩም ምስ VPS ተኣሲሩ ኣሎ። ምስምማዕ ሓበሬታ ንጡፍ እዩ።",
    vpsConnectDesc: "ንርሕቀት ተበጻሕነትን ምትካእን ነቲ ኣብ ከባቢኹም ዘሎ ሰርቨር ምስ VPS ኣራኽቡ",
    connected: "ተኣሲሩ",
    syncEnabled: "ምስምማዕ ኣብ {url} ንጡፍ እዩ",
    vpsUrl: "URL ናይ VPS",
    schoolId: "መለለዪ ቤት ትምህርቲ",
    mainLicense: "ቀንዲ ፈቃድ",
    connecting: "ይራኽብ ኣሎ...",
    connectVps: "VPS ኣራኽብ",
    vpsConnectedToast: "VPS ተኣሲሩ",
    connectionFailed: "ምርክብ ኣይተኻእለን",
    settingsSaved: "ቅንብራት ተቐሚጡ",
    saveFailed: "ምቕማጥ ኣይተኻእለን",
    academicTitle: "ቅንብራት ትምህርቲ",
    academicDesc: "ዕለታት ክፍለ ግዜ፣ መደብ ውጤትን ቅንብር ዓመት ትምህርትን",
    currentAcademicYear: "ዓመት ትምህርቲ ሕጂ",
    termStartDate: "ዕለት መጀመርታ ክፍለ ግዜ",
    termEndDate: "ዕለት መወዳእታ ክፍለ ግዜ",
    gradingScale: "መደብ ውጤት",
    passingGrade: "ውጤት ምሕላፍ",
    communicationTitle: "ርክብ",
    communicationDesc: "ምርጫታት መልእኽትን መበራበርን ቤት ትምህርቲ",
    defaultLanguage: "ነባሪ ቋንቋ",
    notificationEmail: "ኢመይል መልእኽቲ",
    smsProvider: "ኣቕራቢ SMS",
    enableEmailNotifications: "መልእኽቲ ኢመይል ኣንቀሳቕስ",
    enableSmsAlerts: "መበራበሪ SMS ኣንቀሳቕስ",
    accessControlTitle: "ቁጽጽር ተበጻሕነት",
    accessControlDesc: "ፈቐድ ሚናን ፖሊሲታት ጸጥታን",
    allowSelfRegistration: "ባዕሉ ምዝገባ ኣፍቅድ",
    requireParentApproval: "ምጽዳቕ ወላዲ ይሓትት",
    sessionTimeout: "መወዳእታ ክፍለ ግዜ (ብደቒቕ)",
    maxLoginAttempts: "ዝለዓለ ቁጽሪ ፈተነ እተወ",
    twoFactorAuth: "ማረጋገጽ ክልተ ደረጃ",
    systemTitle: "ምርጫታት ስርዓት",
    systemDesc: "ቅንብር ዞባዊን ናይ ምሉእ ስርዓትን",
    timezone: "ዞባ ሰዓት",
    dateFormat: "ቅርጺ ዕለት",
    currency: "ገንዘብ",
    weekStartDay: "መጀመርታ መዓልቲ ሰሙን",
  },
}

const sectionDefs = [
  { key: "academic", title: "academicTitle", icon: Calendar, description: "academicDesc", fields: [
    { key: "current_academic_year", label: "currentAcademicYear", type: "text" },
    { key: "term_start_date", label: "termStartDate", type: "date" },
    { key: "term_end_date", label: "termEndDate", type: "date" },
    { key: "grading_scale", label: "gradingScale", type: "text" },
    { key: "passing_grade", label: "passingGrade", type: "text" },
  ]},
  { key: "communication", title: "communicationTitle", icon: Bell, description: "communicationDesc", fields: [
    { key: "default_language", label: "defaultLanguage", type: "text" },
    { key: "notification_email", label: "notificationEmail", type: "email" },
    { key: "sms_provider", label: "smsProvider", type: "text" },
    { key: "enable_email_notifications", label: "enableEmailNotifications", type: "text" },
    { key: "enable_sms_alerts", label: "enableSmsAlerts", type: "text" },
  ]},
  { key: "access_control", title: "accessControlTitle", icon: Lock, description: "accessControlDesc", fields: [
    { key: "allow_self_registration", label: "allowSelfRegistration", type: "text" },
    { key: "require_parent_approval", label: "requireParentApproval", type: "text" },
    { key: "session_timeout", label: "sessionTimeout", type: "text" },
    { key: "max_login_attempts", label: "maxLoginAttempts", type: "text" },
    { key: "two_factor_auth", label: "twoFactorAuth", type: "text" },
  ]},
  { key: "system", title: "systemTitle", icon: Globe, description: "systemDesc", fields: [
    { key: "timezone", label: "timezone", type: "text" },
    { key: "date_format", label: "dateFormat", type: "text" },
    { key: "currency", label: "currency", type: "text" },
    { key: "week_start_day", label: "weekStartDay", type: "text" },
  ]},
]

export default function AdminSettings() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const [vpsUrl, setVpsUrl] = useState("")
  const [vpsLicense, setVpsLicense] = useState("")
  const [vpsSchoolId, setVpsSchoolId] = useState("")
  const [vpsConnecting, setVpsConnecting] = useState(false)
  const [vpsConnected, setVpsConnected] = useState(false)
  const [vpsError, setVpsError] = useState("")
  const { data: whoami } = useInstallerWhoami()
  const { data: settingsData } = useSettings()

  useEffect(() => {
    if (settingsData) {
      const s = (settingsData as any)?.settings || {}
      const defaults: Record<string, string> = {}
      sectionDefs.forEach((sec: any) => sec.fields.forEach((f: any) => { defaults[f.key] = s[f.key] || "" }))
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValues(defaults)
      setLoading(false)
    } else {
      setLoading(false)
    }
  }, [settingsData])

  const handleVpsConnect = async () => {
    setVpsConnecting(true)
    setVpsError("")
    try {
      const res = await api.post("/installer/connect-vps", {
        vps_url: vpsUrl,
        school_id: vpsSchoolId,
        main_license: vpsLicense,
      })
      if (res.data.success) {
        setVpsConnected(true)
        toast({ title: t.vpsConnectedToast, description: res.data.message })
      }
    } catch (err: any) {
      setVpsError(err.response?.data?.detail || t.connectionFailed)
    } finally {
      setVpsConnecting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await api.put("/settings", { settings: values })
      toast({ title: t.settingsSaved })
    } catch { toast({ title: t.saveFailed, variant: "destructive" }) }
    setSaving(false)
  }

  const isLocal = (whoami as any)?.is_main_school || (whoami as any)?.is_branch

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t.heading}</h1>
          <p className="text-sm text-muted-foreground">{t.subheading}</p>
        </div>
        <Button onClick={handleSave} disabled={saving || loading}>
          <Save className="h-4 w-4" /> {saving ? t.saving : t.saveChanges}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" /> {t.appearance}
          </CardTitle>
          <CardDescription>{t.appearanceDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <AppearanceSettings />
        </CardContent>
      </Card>

      {isLocal && (
        <Card className="border-2 border-dashed border-blue-500/30 bg-blue-500/5">
          <CardHeader className="flex flex-row items-start gap-4">
            <div className="rounded-lg bg-blue-500/10 p-2">
              <Server className="h-5 w-5 text-blue-500" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-lg">{t.vpsConnection}</CardTitle>
              <CardDescription>
                {vpsConnected ? t.vpsConnectedDesc : t.vpsConnectDesc}
              </CardDescription>
            </div>
            {vpsConnected && (
              <div className="flex items-center gap-2 text-sm text-green-500">
                <CheckCircle2 className="h-4 w-4" /> {t.connected}
              </div>
            )}
          </CardHeader>
          <CardContent>
            {vpsConnected ? (
              <div className="flex items-center gap-2 text-sm text-green-600">
                <CheckCircle2 className="h-4 w-4" /> {t.syncEnabled.replace("{url}", vpsUrl || vpsSchoolId)}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">{t.vpsUrl}</label>
                    <Input value={vpsUrl} onChange={e => setVpsUrl(e.target.value)} placeholder="https://schoola-vps.com" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">{t.schoolId}</label>
                    <Input value={vpsSchoolId} onChange={e => setVpsSchoolId(e.target.value.toUpperCase())} placeholder="SCH-0001" className="font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">{t.mainLicense}</label>
                    <Input value={vpsLicense} onChange={e => setVpsLicense(e.target.value.toUpperCase())} placeholder="LIC-ABC-123" className="font-mono" />
                  </div>
                </div>
                {vpsError && (
                  <div className="flex items-center gap-2 text-sm text-red-500">
                    <AlertCircle className="h-4 w-4" /> {vpsError}
                  </div>
                )}
                <Button onClick={handleVpsConnect} disabled={vpsConnecting || !vpsUrl || !vpsSchoolId || !vpsLicense}>
                  {vpsConnecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                  {vpsConnecting ? t.connecting : t.connectVps}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {sectionDefs.map((s, i) => {
          const Icon = s.icon
          return (
            <Card key={i}>
              <CardHeader className="flex flex-row items-start gap-4">
                <div className="rounded-lg bg-primary/10 p-2"><Icon className="h-5 w-5 text-primary" /></div>
                <div className="flex-1">
                  <CardTitle className="text-lg">{(t as any)[s.title]}</CardTitle>
                  <CardDescription>{(t as any)[s.description]}</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {s.fields.map((f: any) => (
                  <div key={f.key} className="space-y-1.5">
                    <label className="text-sm font-medium">{(t as any)[f.label]}</label>
                    <Input value={values[f.key] || ""} type={f.type}
                      onChange={e => setValues({...values, [f.key]: e.target.value})} />
                  </div>
                ))}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Backup & Restore */}
      <BackupCard />

      {/* Passkey Management */}
      <div className="mt-6">
        <PasskeyManager />
      </div>
    </div>
  )
}
