"use client"

/**
 * Dev-only design-system gallery (docs/DESIGN_SYSTEM.md §UI surfaces).
 * Visual check that every component renders correctly in EVERY theme —
 * switch themes with the toggle above and compare, or point Playwright at
 * /design per theme for the screenshot matrix (docs/UI_PLAN.md).
 * Not linked from navigation; reachable by URL only.
 */

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { StatusBadge } from "@/components/ui/status-badge"
import { KPICard } from "@/components/ui/kpi-card"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PageHeader } from "@/components/ui/page-header"
import { AppearanceSettings } from "@/components/layout/appearance-settings"
import { Wallet, GraduationCap, Users, TrendingUp } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Design system gallery",
    description: "Dev-only reference — every component in every theme. Not linked from navigation.",
    buttons: "Buttons",
    buttonsDesc: "Primary / secondary / ghost / destructive — loading & disabled states",
    primaryAction: "Primary action", secondary: "Secondary", ghost: "Ghost",
    del: "Delete", disabled: "Disabled", saving: "Saving…",
    statusChips: "Status chips",
    statusChipsDesc: "Theme-aware (auto-mapped) — must stay AA-readable in every theme",
    defaultBadge: "default badge", outline: "outline", destructive: "destructive",
    money: "Money (ETB)", students: "Students", teachers: "Teachers", collections: "Collections",
    forms: "Forms",
    formsDesc: "Labels, inputs, validation hint — tabular figures on number fields",
    fullName: "Full name",
    ethiopicHint: "Ethiopic text must not clip or overflow.",
    amount: "Amount (ETB)",
    moneyHint: "Money fields align on tabular figures.",
    emptyLoading: "Empty / loading states",
    noCards: "No cards assigned yet",
    noCardsDesc: "Assign a card — it will appear here after it is saved.",
    refresh: "Refresh",
    loadingAssignments: "Loading recent assignments",
    fetchingLatest: "Fetching the latest data…",
    skeletonLoaders: "Skeleton loaders",
    tabs: "Tabs",
    invoices: "Invoices", payments: "Payments", children: "Children",
    tabOne: "Tab content one — solid surface.",
    tabTwo: "Tab content two.",
    tabThree: "Tab content three.",
  },
  am: {
    title: "የንድፍ ስርዓት ማሳያ",
    description: "ለገንቢዎች ብቻ የሆነ ማጣቀሻ — እያንዳንዱ አካል በእያንዳንዱ ገጽታ። ከአሰሳ አልተገናኘም።",
    buttons: "አዝራሮች",
    buttonsDesc: "ዋና / ሁለተኛ / መንፈስ / አጥፊ — የመጫን እና የተሰናከሉ ሁኔታዎች",
    primaryAction: "ዋና ተግባር", secondary: "ሁለተኛ", ghost: "መንፈስ",
    del: "አጥፋ", disabled: "ተሰናክሏል", saving: "በማስቀመጥ ላይ…",
    statusChips: "የሁኔታ ታጎች",
    statusChipsDesc: "ከገጽታ ጋር የሚሄድ (በራስ-ሰር የተያዘ) — በእያንዳንዱ ገጽታ በAA ሊነበብ ይገባል",
    defaultBadge: "ነባሪ ታግ", outline: "ውጫዊ መስመር", destructive: "አጥፊ",
    money: "ገንዘብ (ETB)", students: "ተማሪዎች", teachers: "መምህራን", collections: "ስብስቦች",
    forms: "ቅጾች",
    formsDesc: "ስያሜዎች፣ ግብዓቶች፣ የማረጋገጫ ፍንጭ — በቁጥር መስኮች ላይ ተመጣጣኝ አሃዞች",
    fullName: "ሙሉ ስም",
    ethiopicHint: "የኢትዮጵያ ጽሑፍ መቆረጥ ወይም መጨፈፍ የለበትም።",
    amount: "መጠን (ETB)",
    moneyHint: "የገንዘብ መስኮች በተመጣጣኝ አሃዞች ይሰለፋሉ።",
    emptyLoading: "ባዶ / በመጫን ላይ ያሉ ሁኔታዎች",
    noCards: "እስካሁን ምንም ካርድ አልተሰጠም",
    noCardsDesc: "ካርድ ይመድቡ — ከተቀመጠ በኋላ እዚህ ይታያል።",
    refresh: "አድስ",
    loadingAssignments: "የቅርብ ምድቦችን በመጫን ላይ",
    fetchingLatest: "የቅርብ መረጃን በማምጣት ላይ…",
    skeletonLoaders: "የአጽም አስጫኝ አካላት",
    tabs: "ትሮች",
    invoices: "ደረሰኝ ጥያቄዎች", payments: "ክፍያዎች", children: "ልጆች",
    tabOne: "የትር ይዘት አንድ — ጠንካራ ገጽታ።",
    tabTwo: "የትር ይዘት ሁለት።",
    tabThree: "የትር ይዘት ሶስት።",
  },
  om: {
    title: "Agaarsii Sirna Dizaayinii",
    description: "Qajeelfama hojjetaa ijaarsaa qofaaf — qaamni hundi bifa hunda keessatti. Karaa navigeeshinii hin hidhamne.",
    buttons: "Qaamolee Doorsaa",
    buttonsDesc: "Jalqabaa / lammaffaa / hafuuraa / balleessaa — haala fe'aa & dhaabataa",
    primaryAction: "Gocha jalqabaa", secondary: "Lammaffaa", ghost: "Hafuuraa",
    del: "Balleessi", disabled: "Dhaabateera", saving: "Olkaa'aa jira…",
    statusChips: "Chaappayyee Haalaa",
    statusChipsDesc: "Bifa waliin deemu (ofumaan walqabate) — bifa hunda keessatti AA dubbatamuu qaba",
    defaultBadge: "chaappayyaa durtii", outline: "daayiraa alaa", destructive: "balleessaa",
    money: "Maallaqa (ETB)", students: "Barattoota", teachers: "Barsiisota", collections: "Walitti qabaa",
    forms: "Foormii",
    formsDesc: "Mallattoo, galcha, yaadachiisa mirkaneessaa — dirreewwan lakkoofsaa irratti lakkoofsa wal madaalu",
    fullName: "Maqaa guutuu",
    ethiopicHint: "Barruun Itoophiyaa hin cituu, hin dhangala'uu qabu.",
    amount: "Hamma (ETB)",
    moneyHint: "Dirreewwan maallaqaa lakkoofsa wal madaaluun tarreeffamu.",
    emptyLoading: "Haala duwwaa / fe'aa",
    noCards: "Ammaaf kaardii hin kennamne",
    noCardsDesc: "Kaardii ramadi — erga olkaa'amee booda asitti mul'ata.",
    refresh: "Haaromsi",
    loadingAssignments: "Ramaddiiwwan dhihoo fe'aa jira",
    fetchingLatest: "Odeeffannoo haaraa fidee jira…",
    skeletonLoaders: "Fe'aa lafee",
    tabs: "Tabbii",
    invoices: "Nagahee gaafannoo", payments: "Kaffaltii", children: "Ijaan",
    tabOne: "Qabiyyee tabbii tokko — bifa cimaa.",
    tabTwo: "Qabiyyee tabbii lama.",
    tabThree: "Qabiyyee tabbii sadii.",
  },
  ti: {
    title: "መርኣዪ ስርዓት ንድፊ",
    description: "ንገንቢያት ጥራይ ዝኾነ መወከሲ — ኩሉ ኣካል ኣብ ኩሉ ገጽታ። ካብ ናቪጌሽን ኣይተሓንጠቐን።",
    buttons: "ቁልፍታት",
    buttonsDesc: "ቀንዲ / ካልኣይ / ቅርጺ ዘይብሉ / ኣጥፋኢ — ኩነታት ጽዓንን ምድኻምን",
    primaryAction: "ቀንዲ ተግባር", secondary: "ካልኣይ", ghost: "ቅርጺ ዘይብሉ",
    del: "ኣጥፍእ", disabled: "ተዓጽዩ", saving: "ይቕመጥ ኣሎ…",
    statusChips: "ቺፕታት ኩነታት",
    statusChipsDesc: "ንገጽታ ዝርዳእ (ብራስ-ሰር ዝተደላየ) — ኣብ ኩሉ ገጽታ ብAA ተነባቢ ክኸውን ኣለዎ",
    defaultBadge: "ናይ ልሙድ ባጅ", outline: "ናይ ውጻኢ መስመር", destructive: "ኣጥፋኢ",
    money: "ገንዘብ (ETB)", students: "ተምሃሮ", teachers: "መምሃራን", collections: "ኣሰባስቦ",
    forms: "ቅጥዕታት",
    formsDesc: "ስያሜታት፣ መእተዊታት፣ ምልክት መረጋገጺ — ኣብ መስከታት ቁጽሪ ብተመጣጣኒ ዝቐመጡ ቁጽርታት",
    fullName: "ምሉእ ስም",
    ethiopicHint: "ጽሑፍ ኢትዮጵያዊ ክቕረጽ ወይ ክፈስስ የብሉን።",
    amount: "መጠን (ETB)",
    moneyHint: "መስከታት ገንዘብ ብተመጣጣኒ ቁጽርታት ይሰለፉ።",
    emptyLoading: "ኩነታት ባዶ / ጽዓን",
    noCards: "ክሳብ ሕጂ ካርድታት ኣይተመደቡን",
    noCardsDesc: "ካርድ መድቡ — ድሕሪ ምቕማጡ ኣብዚ ይቕረብ።",
    refresh: "ኣሐድስ",
    loadingAssignments: "ምድባት ቀረባ ይጽዓን ኣሎ",
    fetchingLatest: "ሓድሽ ሓበሬታ ይሕዝ ኣሎ…",
    skeletonLoaders: "ስኬለት መጽዓን",
    tabs: "ታብታት",
    invoices: "ደረሰኝታት", payments: "ክፍሊታት", children: "ቆልዑ",
    tabOne: "ትሕዝቶ ታብ ሓደ — ጽኑዕ ገጽታ።",
    tabTwo: "ትሕዝቶ ታብ ክልተ።",
    tabThree: "ትሕዝቶ ታብ ሰለስተ።",
  },
}

export default function DesignGalleryPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div className="container mx-auto max-w-6xl space-y-8 px-4 py-8">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={<AppearanceSettings />}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t.buttons}</CardTitle>
          <CardDescription>{t.buttonsDesc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button>{t.primaryAction}</Button>
          <Button variant="outline">{t.secondary}</Button>
          <Button variant="ghost">{t.ghost}</Button>
          <Button variant="destructive">{t.del}</Button>
          <Button disabled>{t.disabled}</Button>
          <Button disabled><TrendingUp className="mr-2 h-4 w-4 animate-pulse" />{t.saving}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.statusChips}</CardTitle>
          <CardDescription>{t.statusChipsDesc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {["active", "pending", "overdue", "paid", "partial", "suspended", "expired", "draft", "completed", "new"].map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
          <Separator className="my-2" />
          <Badge>{t.defaultBadge}</Badge>
          <Badge variant="secondary">{t.secondary}</Badge>
          <Badge variant="outline">{t.outline}</Badge>
          <Badge variant="destructive">{t.destructive}</Badge>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard title={t.money} value="Br 128,450.00" icon={Wallet} iconColor="text-emerald-600" />
        <KPICard title={t.students} value={1240} icon={GraduationCap} iconColor="text-blue-600" trend={{ value: "+4.2%", positive: true }} />
        <KPICard title={t.teachers} value={63} icon={Users} iconColor="text-purple-600" />
        <KPICard title={t.collections} value="Br 92.4K" icon={TrendingUp} iconColor="text-amber-600" sparklineData={[120, 130, 125, 140, 138, 150, 148, 160, 158, 172]} trend={{ value: "+3.1%", positive: true }} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.forms}</CardTitle>
          <CardDescription>{t.formsDesc}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="g-name">{t.fullName}</Label>
            <Input id="g-name" placeholder="አበበ በቅሶ መሀመድ" />
            <p className="text-xs text-muted-foreground">{t.ethiopicHint}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-amount">{t.amount}</Label>
            <Input id="g-amount" type="number" inputMode="decimal" placeholder="0.00" className="text-right tabular-nums" />
            <p className="text-xs text-muted-foreground">{t.moneyHint}</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t.emptyLoading}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <EmptyState
              title={t.noCards}
              description={t.noCardsDesc}
              action={{ label: t.refresh, onClick: () => {} }}
            />
            <EmptyState variant="loading" title={t.loadingAssignments} description={t.fetchingLatest} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t.skeletonLoaders}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{t.tabs}</CardTitle></CardHeader>
        <CardContent>
          <Tabs defaultValue="one">
            <TabsList>
              <TabsTrigger value="one">{t.invoices}</TabsTrigger>
              <TabsTrigger value="two">{t.payments}</TabsTrigger>
              <TabsTrigger value="three">{t.children}</TabsTrigger>
            </TabsList>
            <TabsContent value="one" className="pt-2 text-sm text-muted-foreground">{t.tabOne}</TabsContent>
            <TabsContent value="two" className="pt-2 text-sm text-muted-foreground">{t.tabTwo}</TabsContent>
            <TabsContent value="three" className="pt-2 text-sm text-muted-foreground">{t.tabThree}</TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
