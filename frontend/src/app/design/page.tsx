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

export default function DesignGalleryPage() {
  return (
    <div className="container mx-auto max-w-6xl space-y-8 px-4 py-8">
      <PageHeader
        title="Design system gallery"
        description="Dev-only reference — every component in every theme. Not linked from navigation."
        actions={<AppearanceSettings />}
      />

      <Card>
        <CardHeader>
          <CardTitle>Buttons</CardTitle>
          <CardDescription>Primary / secondary / ghost / destructive — loading & disabled states</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button>Primary action</Button>
          <Button variant="outline">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button disabled>Disabled</Button>
          <Button disabled><TrendingUp className="mr-2 h-4 w-4 animate-pulse" />Saving…</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status chips</CardTitle>
          <CardDescription>Theme-aware (auto-mapped) — must stay AA-readable in every theme</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {["active", "pending", "overdue", "paid", "partial", "suspended", "expired", "draft", "completed", "new"].map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
          <Separator className="my-2" />
          <Badge>default badge</Badge>
          <Badge variant="secondary">secondary</Badge>
          <Badge variant="outline">outline</Badge>
          <Badge variant="destructive">destructive</Badge>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard title="Money (ETB)" value="Br 128,450.00" icon={Wallet} iconColor="text-emerald-600" />
        <KPICard title="Students" value={1240} icon={GraduationCap} iconColor="text-blue-600" trend={{ value: "+4.2%", positive: true }} />
        <KPICard title="Teachers" value={63} icon={Users} iconColor="text-purple-600" />
        <KPICard title="Collections" value="Br 92.4K" icon={TrendingUp} iconColor="text-amber-600" sparklineData={[120, 130, 125, 140, 138, 150, 148, 160, 158, 172]} trend={{ value: "+3.1%", positive: true }} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Forms</CardTitle>
          <CardDescription>Labels, inputs, validation hint — tabular figures on number fields</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="g-name">Full name</Label>
            <Input id="g-name" placeholder="አበበ በቅሶ መሀመድ" />
            <p className="text-xs text-muted-foreground">Ethiopic text must not clip or overflow.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-amount">Amount (ETB)</Label>
            <Input id="g-amount" type="number" inputMode="decimal" placeholder="0.00" className="text-right tabular-nums" />
            <p className="text-xs text-muted-foreground">Money fields align on tabular figures.</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Empty / loading states</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <EmptyState
              title="No cards assigned yet"
              description="Assign a card — it will appear here after it is saved."
              action={{ label: "Refresh", onClick: () => {} }}
            />
            <EmptyState variant="loading" title="Loading recent assignments" description="Fetching the latest data…" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Skeleton loaders</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Tabs</CardTitle></CardHeader>
        <CardContent>
          <Tabs defaultValue="one">
            <TabsList>
              <TabsTrigger value="one">Invoices</TabsTrigger>
              <TabsTrigger value="two">Payments</TabsTrigger>
              <TabsTrigger value="three">Children</TabsTrigger>
            </TabsList>
            <TabsContent value="one" className="pt-2 text-sm text-muted-foreground">Tab content one — solid surface.</TabsContent>
            <TabsContent value="two" className="pt-2 text-sm text-muted-foreground">Tab content two.</TabsContent>
            <TabsContent value="three" className="pt-2 text-sm text-muted-foreground">Tab content three.</TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
