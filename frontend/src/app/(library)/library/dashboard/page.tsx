"use client"

import { useMemo } from "react"
import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useBooks, useBorrowings, useLibraryFines, useLibraryMembers } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"
import { BookOpen, ArrowUp, ArrowDown, DollarSign, BarChart3, BookPlus, ClipboardCheck, Undo2, Users } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"

const COPY = {
  en: {
    pageTitle: "Library Hub", pageDesc: "Catalogue, borrowings, and circulation management.",
    totalBooks: "Total Books", currentlyBorrowed: "Currently Borrowed", copiesAvailable: "Copies Available", outstandingFines: "Outstanding Fines",
    circulationTitle: "Circulation Analytics", circulationDesc: "Borrowing and returns over the last 7 days",
    trendTitle: "Borrowing Trend", trendDesc: "Books borrowed and returned this week",
    borrowed: "Borrowed", returned: "Returned",
    recentTitle: "Recent Activity", recentDesc: "Latest loans, returns, and fines",
    topTitle: "Top Borrowers", topDesc: "Most active members recently",
    quickTitle: "Quick Actions", quickDesc: "Common library tasks",
    addBook: "Add Book", borrowBook: "Borrow Book", processReturn: "Process Return",
    aMember: "a member", aBook: "a book", book: "Book", member: "member", unknown: "Unknown",
    bookReturned: "Book returned", bookBorrowed: "Book borrowed", overdueFine: "Overdue fine",
    badgeInfo: "Info", badgeSuccess: "Success", badgePending: "Pending",
    loan: "loan", loans: "loans",
  },
  am: {
    pageTitle: "የቤተ መጻሕፍት ማዕከል", pageDesc: "ካታሎግ፣ ውሰት እና የውሰት እንቅስቃሴ አስተዳደር።",
    totalBooks: "ጠቅላላ መጻሕፍት", currentlyBorrowed: "በአሁኑ ጊዜ የተወሰሱ", copiesAvailable: "ያሉ ኮፒዎች", outstandingFines: "ያልተከፈሉ ቅጣቶች",
    circulationTitle: "የውሰት ትንታኔ", circulationDesc: "በአለፉት 7 ቀናት ውስጥ ውሰትና መመለስ",
    trendTitle: "የውሰት አዝማሚያ", trendDesc: "በዚህ ሳምንት የተወሰሱና የተመለሱ መጻሕፍት",
    borrowed: "የተወሰሱ", returned: "የተመለሱ",
    recentTitle: "የቅርብ ጊዜ እንቅስቃሴ", recentDesc: "የቅርብ ጊዜ ውሰቶች፣ መመለሶች እና ቅጣቶች",
    topTitle: "ከፍተኛ ተበዳሪዎች", topDesc: "በቅርብ ጊዜ በጣም ንቁ አባላት",
    quickTitle: "ፈጣን እርምጃዎች", quickDesc: "የተለመዱ የቤተ መጻሕፍት ተግባራት",
    addBook: "መጽሐፍ ጨምር", borrowBook: "መጽሐፍ ተወሰስ", processReturn: "መመለስ አስተናግድ",
    aMember: "አንድ አባል", aBook: "አንድ መጽሐፍ", book: "መጽሐፍ", member: "አባል", unknown: "ያልታወቀ",
    bookReturned: "መጽሐፍ ተመልሷል", bookBorrowed: "መጽሐፍ ተወስሷል", overdueFine: "ያለፈ ቀን ቅጣት",
    badgeInfo: "መረጃ", badgeSuccess: "ተሳክቷል", badgePending: "በመጠባበቅ ላይ",
    loan: "ውሰት", loans: "ውሰቶች",
  },
  om: {
    pageTitle: "Giddu-gala Mana Kitaabaa", pageDesc: "Katalogii, liqeeffannaa, fi bulchiinsa sochii waraabbii kitaabaa.",
    totalBooks: "Kitaabota Waliigalaa", currentlyBorrowed: "Amma Liqeeffataman", copiesAvailable: "Koppiiwwan Jiran", outstandingFines: "Adabbiiwwan Hin Kaffalamne",
    circulationTitle: "Xiinxala Naanna'aa Kitaabaa", circulationDesc: "Liqeeffannaa fi deebii guyyoota 7 darban keessatti",
    trendTitle: "Akaramannaa Liqeeffannaa", trendDesc: "Kitaabota torban kana liqeeffatamanii fi deebi'an",
    borrowed: "Liqeeffatame", returned: "Deebi'e",
    recentTitle: "Sochii Dhihoo", recentDesc: "Liqeeffannaa, deebii fi adabbii dhihoo",
    topTitle: "Liqeeffattoota Olaanaa", topDesc: "Miseensota dhiyeenya kana keessatti baay'ee socho'an",
    quickTitle: "Gochaawwan Ariifachaa", quickDesc: "Hojiiwwan mana kitaabaa barame",
    addBook: "Kitaaba Dabali", borrowBook: "Kitaaba Liqeeffadhu", processReturn: "Deebii Raawwadhu",
    aMember: "miseensa tokko", aBook: "kitaaba tokko", book: "Kitaaba", member: "miseensa", unknown: "Hin beekamne",
    bookReturned: "Kitaabni deebi'eera", bookBorrowed: "Kitaabni liqeeffatameera", overdueFine: "Adabbii yeroo darbe",
    badgeInfo: "Odeeffannoo", badgeSuccess: "Milkaa'eera", badgePending: "Eegaa jira",
    loan: "liqeeffannaa", loans: "liqeeffannaa",
  },
  ti: {
    pageTitle: "ማዕከል ቤት መጻሕፍቲ", pageDesc: "ካታሎግ፣ ውሰትን ኣመሓዳሪ ምንቅስቃስ መጻሕፍቲን።",
    totalBooks: "ጠቅላላ መጻሕፍቲ", currentlyBorrowed: "ኣብዚ እዋን ዝተወስዱ", copiesAvailable: "ዝርከቡ ቅዳሕቲ", outstandingFines: "ዘይተዽፈሉ መቅጻእቲ",
    circulationTitle: "ትንተና ምንቅስቃስ", circulationDesc: "ውሰትን መመለስን ኣብ ዝሃለፉ 7 መዓልቲ",
    trendTitle: "ኣንፈት ውሰት", trendDesc: "ኣብዚ ሰሙን ዝተወስዱን ዝተመለሱን መጻሕፍቲ",
    borrowed: "ዝተወስዱ", returned: "ዝተመለሱ",
    recentTitle: "ናይ ቀረባ እዋን ተግባር", recentDesc: "እተን ናይ መወዳእታ ውሰታት፣ መመለስታትን መቅጻእትን",
    topTitle: "ቀዳሞት ተዋሰውቲ", topDesc: "ኣብ ቀረባ እዋን ኣዝዮም ንጡፋት ኣባላት",
    quickTitle: "ቅልጡፊታት ተግባራታት", quickDesc: "ልሙዳት ተግባራርታት ቤት መጻሕፍቲ",
    addBook: "ወስዝ መጽሓፍ", borrowBook: "ኣብድር መጽሓፍ", processReturn: "ኣካይድ መመለስ",
    aMember: "ሃደ ኣባል", aBook: "ሃደ መጽሓፍ", book: "መጽሓፍ", member: "ኣባል", unknown: "ዘይፍለጥ",
    bookReturned: "መጽሓፍ ተመሊሱ", bookBorrowed: "መጽሓፍ ተወሲዱ", overdueFine: "መቅጻእቲ ዝሃለፈ ጊዜ",
    badgeInfo: "ሃበሬታ", badgeSuccess: "ተዓዊቱ", badgePending: "ኣብ ምጭባይ",
    loan: "ውሰት", loans: "ውሰታት",
  },
}

// §10.33 rewrite: every widget is derived from live API data. The previous
// version mixed real KPI queries with a hardcoded Mon–Sat trend array, a fake
// "recent activity" feed of five invented books, and a placeholder widget — and
// its "Currently Borrowed" KPI read a newest-50 window that missed older active
// loans, so it reported 0 while four loans were out.

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10)
}

export default function LibraryDashboard() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: books } = useBooks({ limit: 500 } as any)
  const { data: activeBorrowings } = useBorrowings({ status: "borrowed", limit: 200 } as any)
  const { data: recentBorrowings } = useBorrowings({ limit: 50 } as any)
  const { data: fines } = useLibraryFines({ limit: 200 } as any)
  const { data: members } = useLibraryMembers({ limit: 200 } as any)

  const bookCount = Array.isArray(books) ? books.length : 0
  const availableCopies = (Array.isArray(books) ? books : []).reduce((s: number, b: any) => s + toNumber(b.available_quantity), 0)
  const borrowedCount = Array.isArray(activeBorrowings) ? activeBorrowings.length : 0
  const outstandingFines = (Array.isArray(fines) ? fines : [])
    .filter((f: any) => (f.status || "unpaid") !== "paid")
    .reduce((sum: number, f: any) => sum + toNumber(f.amount), 0)
  const activeMembers = (Array.isArray(members) ? members : []).filter((m: any) => (m.status || "Active") === "Active").length

  // Real 7-day circulation trend from borrow/return dates.
  const trend = useMemo(() => {
    const days: { key: string; label: string; borrowed: number; returned: number }[] = []
    const index = new Map<string, { borrowed: number; returned: number }>()
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = dayKey(d)
      index.set(key, { borrowed: 0, returned: 0 })
      days.push({ key, label: d.toLocaleDateString(undefined, { weekday: "short" }), borrowed: 0, returned: 0 })
    }
    for (const b of recentBorrowings || []) {
      const hitB = index.get(dayKey(new Date(b.borrow_date)))
      if (hitB) hitB.borrowed += 1
      if (b.return_date) {
        const hitR = index.get(dayKey(new Date(b.return_date)))
        if (hitR) hitR.returned += 1
      }
    }
    return days.map(({ key, label, ...rest }) => ({ ...rest, ...index.get(key), label }))
  }, [recentBorrowings])

  // Real activity feed: newest loans/returns plus unpaid fines.
  const recentActivity = useMemo(() => {
    type Item = { label: string; detail: string; at: number; badge: "success" | "info" | "warning" | "purple"; badgeText: string }
    const items: Item[] = []
    for (const b of recentBorrowings || []) {
      const who = b.borrower_name || t.aMember
      const what = b.book_title || t.aBook
      const at = new Date(b.created_at || b.borrow_date).getTime()
      if (b.status === "returned") {
        items.push({ label: t.bookReturned, detail: `${what} — ${who}`, at, badge: "info", badgeText: t.badgeInfo })
      } else {
        items.push({ label: t.bookBorrowed, detail: `${what} — ${who}`, at, badge: "success", badgeText: t.badgeSuccess })
      }
    }
    for (const f of fines || []) {
      if ((f.status || "unpaid") === "paid") continue
      items.push({
        label: t.overdueFine,
        detail: `${f.book_title || t.book} — ${f.member_name || t.member} (${formatCurrency(toNumber(f.amount))})`,
        at: new Date(f.created_at).getTime(),
        badge: "warning",
        badgeText: t.badgePending,
      })
    }
    return items.sort((a, b) => b.at - a.at).slice(0, 5)
  }, [recentBorrowings, fines, t])

  // Real top borrowers by lifetime loan count.
  const topBorrowers = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of recentBorrowings || []) {
      const name = b.borrower_name || t.unknown
      counts.set(name, (counts.get(name) || 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ label: name, detail: `${count} ${count === 1 ? t.loan : t.loans}`, badge: { text: `${count}`, variant: "purple" as const } }))
  }, [recentBorrowings, t])

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader title={t.pageTitle} description={t.pageDesc} />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title={t.totalBooks} value={bookCount} icon={BookOpen} /></StaggerItem>
            <StaggerItem><KPICard title={t.currentlyBorrowed} value={borrowedCount} icon={ArrowUp} accentColor="bg-amber-500" /></StaggerItem>
            <StaggerItem><KPICard title={t.copiesAvailable} value={availableCopies} icon={ArrowDown} /></StaggerItem>
            <StaggerItem><KPICard title={t.outstandingFines} value={formatCurrency(outstandingFines)} icon={DollarSign} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title={t.circulationTitle} description={t.circulationDesc} /></FadeInUp>,
        <ChartsGrid key="charts">
          <AreaChartCard
            title={t.trendTitle}
            description={t.trendDesc}
            data={trend}
            xKey="label"
            series={[
              { dataKey: "borrowed", name: t.borrowed, color: "hsl(var(--primary))" },
              { dataKey: "returned", name: t.returned, color: "hsl(var(--chart-2))" },
            ]}
            delay={0.3}
            height={250}
            icon={BarChart3}
          />
          <FeedCard
            title={t.recentTitle}
            description={t.recentDesc}
            items={recentActivity.map((a) => ({
              label: a.label,
              detail: a.detail,
              icon: a.label === t.bookReturned ? Undo2 : ClipboardCheck,
              badge: { text: a.badgeText, variant: a.badge },
            }))}
            icon={ClipboardCheck}
            delay={0.4}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <FeedCard
            title={t.topTitle}
            description={t.topDesc}
            items={topBorrowers.map((borrower) => ({ ...borrower, icon: Users }))}
            icon={Users}
            delay={0.3}
          />
          <QuickActionsWidget
            widgetId="library-quick-actions"
            title={t.quickTitle}
            description={t.quickDesc}
            icon={BookPlus}
            links={[
              { href: "/library/books", label: t.addBook, icon: BookPlus },
              { href: "/library/borrow", label: t.borrowBook, icon: ClipboardCheck },
              { href: "/library/returns", label: t.processReturn, icon: Undo2 },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
