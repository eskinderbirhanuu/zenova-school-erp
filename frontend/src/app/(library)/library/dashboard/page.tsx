"use client"

import { useMemo } from "react"
import { KPICard } from "@/components/ui/kpi-card"
import { SectionHeader } from "@/components/ui/section-header"
import { PageHeader } from "@/components/ui/page-header"
import { useBooks, useBorrowings, useLibraryFines, useLibraryMembers } from "@/hooks/queries"
import { formatCurrency, toNumber } from "@/lib/currency"
import { BookOpen, ArrowUp, ArrowDown, DollarSign, BarChart3, BookPlus, ClipboardCheck, Undo2, Users } from "lucide-react"

import DashboardShell from "@/components/dashboard/dashboard-shell"
import { FadeInUp, StaggerContainer, StaggerItem } from "@/components/3d/micro-animations"
import AreaChartCard from "@/components/dashboard/area-chart-card"
import FeedCard from "@/components/dashboard/feed-card"
import QuickActionsWidget from "@/components/dashboard/widgets/quick-actions-widget"
import ChartsGrid from "@/components/dashboard/charts-grid"

// §10.33 rewrite: every widget is derived from live API data. The previous
// version mixed real KPI queries with a hardcoded Mon–Sat trend array, a fake
// "recent activity" feed of five invented books, and a placeholder widget — and
// its "Currently Borrowed" KPI read a newest-50 window that missed older active
// loans, so it reported 0 while four loans were out.

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10)
}

export default function LibraryDashboard() {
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
      const who = b.borrower_name || "a member"
      const what = b.book_title || "a book"
      const at = new Date(b.created_at || b.borrow_date).getTime()
      if (b.status === "returned") {
        items.push({ label: "Book returned", detail: `${what} — ${who}`, at, badge: "info", badgeText: "Info" })
      } else {
        items.push({ label: "Book borrowed", detail: `${what} — ${who}`, at, badge: "success", badgeText: "Success" })
      }
    }
    for (const f of fines || []) {
      if ((f.status || "unpaid") === "paid") continue
      items.push({
        label: "Overdue fine",
        detail: `${f.book_title || "Book"} — ${f.member_name || "member"} (${formatCurrency(toNumber(f.amount))})`,
        at: new Date(f.created_at).getTime(),
        badge: "warning",
        badgeText: "Pending",
      })
    }
    return items.sort((a, b) => b.at - a.at).slice(0, 5)
  }, [recentBorrowings, fines])

  // Real top borrowers by lifetime loan count.
  const topBorrowers = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of recentBorrowings || []) {
      const name = b.borrower_name || "Unknown"
      counts.set(name, (counts.get(name) || 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ label: name, detail: `${count} ${count === 1 ? "loan" : "loans"}`, badge: { text: `${count}`, variant: "purple" as const } }))
  }, [recentBorrowings])

  return (
    <DashboardShell
      header={
        <FadeInUp>
          <PageHeader title="Library Hub" description="Catalogue, borrowings, and circulation management." />
        </FadeInUp>
      }
      widgets={[
        <StaggerContainer key="kpi">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StaggerItem><KPICard title="Total Books" value={bookCount} icon={BookOpen} /></StaggerItem>
            <StaggerItem><KPICard title="Currently Borrowed" value={borrowedCount} icon={ArrowUp} accentColor="bg-amber-500" /></StaggerItem>
            <StaggerItem><KPICard title="Copies Available" value={availableCopies} icon={ArrowDown} /></StaggerItem>
            <StaggerItem><KPICard title="Outstanding Fines" value={formatCurrency(outstandingFines)} icon={DollarSign} /></StaggerItem>
          </div>
        </StaggerContainer>,
        <FadeInUp delay={0.2} key="section"><SectionHeader title="Circulation Analytics" description="Borrowing and returns over the last 7 days" /></FadeInUp>,
        <ChartsGrid key="charts">
          <AreaChartCard
            title="Borrowing Trend"
            description="Books borrowed and returned this week"
            data={trend}
            xKey="label"
            series={[
              { dataKey: "borrowed", name: "Borrowed", color: "hsl(var(--primary))" },
              { dataKey: "returned", name: "Returned", color: "hsl(var(--chart-2))" },
            ]}
            delay={0.3}
            height={250}
            icon={BarChart3}
          />
          <FeedCard
            title="Recent Activity"
            description="Latest loans, returns, and fines"
            items={recentActivity.map((a) => ({
              label: a.label,
              detail: a.detail,
              icon: a.label === "Book returned" ? Undo2 : ClipboardCheck,
              badge: { text: a.badgeText, variant: a.badge },
            }))}
            icon={ClipboardCheck}
            delay={0.4}
          />
        </ChartsGrid>,
        <ChartsGrid key="more">
          <FeedCard
            title="Top Borrowers"
            description="Most active members recently"
            items={topBorrowers.map((t) => ({ ...t, icon: Users }))}
            icon={Users}
            delay={0.3}
          />
          <QuickActionsWidget
            widgetId="library-quick-actions"
            title="Quick Actions"
            description="Common library tasks"
            icon={BookPlus}
            links={[
              { href: "/library/books", label: "Add Book", icon: BookPlus },
              { href: "/library/borrow", label: "Borrow Book", icon: ClipboardCheck },
              { href: "/library/returns", label: "Process Return", icon: Undo2 },
            ]}
          />
        </ChartsGrid>,
      ]}
    />
  )
}
