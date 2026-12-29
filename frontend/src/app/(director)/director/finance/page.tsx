"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DollarSign, TrendingUp, TrendingDown, PiggyBank, Loader2 } from "lucide-react"
import { useAccounts, usePayments, useInvoices } from "@/hooks/queries"
import { toNumber, formatCurrency } from "@/lib/currency"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Finance Overview",
    totalRevenue: "Total Revenue",
    totalExpenses: "Total Expenses",
    netBalance: "Net Balance",
    outstandingFees: "Outstanding Fees",
    allAccounts: "All accounts",
    availableFunds: "Available funds",
    pendingInvoices: "Pending invoices",
    recentPayments: "Recent Payments",
    description: "Description",
    method: "Method",
    amount: "Amount",
    date: "Date",
    noPayments: "No payments yet",
    payment: "Payment",
  },
  am: {
    title: "የፋይናንስ አጠቃላይ እይታ",
    totalRevenue: "አጠቃላይ ገቢ",
    totalExpenses: "አጠቃላይ ወጪ",
    netBalance: "የተጣራ ቀሪ ሂሳብ",
    outstandingFees: "ያልተከፈሉ ክፍያዎች",
    allAccounts: "ሁሉም ሂሳቦች",
    availableFunds: "ያለው ገንዘብ",
    pendingInvoices: "በመጠባበቅ ላይ ያሉ ደረሰኝ ጥያቄዎች",
    recentPayments: "የቅርብ ጊዜ ክፍያዎች",
    description: "መግለጫ",
    method: "የክፍያ ዘዴ",
    amount: "መጠን",
    date: "ቀን",
    noPayments: "እስካሁን ክፍያ የለም",
    payment: "ክፍያ",
  },
  om: {
    title: "Ilaalcha Faayinaansii",
    totalRevenue: "Galii Waliigalaa",
    totalExpenses: "Baasii Waliigalaa",
    netBalance: "Baqii Qulqulluu",
    outstandingFees: "Kaffaltiiwwan Hin Xumuramne",
    allAccounts: "Herrega hunda",
    availableFunds: "Maallaqa jiru",
    pendingInvoices: "Nagaheewwan gaafannoo eegaa jiran",
    recentPayments: "Kaffaltiiwwan Dhiyoo",
    description: "Ibsa",
    method: "Mala",
    amount: "Hamma",
    date: "Guyyaa",
    noPayments: "Ammaaf kaffaltiin hin jiru",
    payment: "Kaffaltii",
  },
  ti: {
    title: "ሓፈሻዊ ትርኢት ፋይናንስ",
    totalRevenue: "ጠቅላላ ኣታዊ",
    totalExpenses: "ጠቅላላ ወጻኢታት",
    netBalance: "ንጹር ቀሪ ሂሳብ",
    outstandingFees: "ዘይተኸፍሉ ክፍሊታት",
    allAccounts: "ኩሎም ሕሳባት",
    availableFunds: "ዘሎ ገንዘብ",
    pendingInvoices: "ደረሰናት ኣብ ምጽባይ",
    recentPayments: "ናይ ቀረባ ክፍሊታት",
    description: "መግለጺ",
    method: "ዘዴ",
    amount: "መጠን",
    date: "ዕለት",
    noPayments: "ክሳብ ሕጂ ክፍሊት የለን",
    payment: "ክፍሊት",
  },
}

export default function DirectorFinance() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data: accounts, isLoading: accountsLoading } = useAccounts()
  const { data: payments, isLoading: paymentsLoading } = usePayments({ limit: 5 } as any)
  const { data: invoices, isLoading: invoicesLoading } = useInvoices({ limit: 5 } as any)

  const loading = accountsLoading || paymentsLoading || invoicesLoading

  const accountsList = accounts || []
  const paymentsList = payments || []
  const invoicesList = invoices || []

  const revenueAccounts = accountsList.filter((a: any) => a.type === "revenue" || a.normal_side === "credit")
  const expenseAccounts = accountsList.filter((a: any) => a.type === "expense" || a.normal_side === "debit")
  const totalRevenue = revenueAccounts.reduce((s: number, a: any) => s + toNumber(a.balance), 0)
  const totalExpenses = expenseAccounts.reduce((s: number, a: any) => s + toNumber(a.balance), 0)
  const outstandingInvoices = invoicesList.filter((i: any) => i.status === "pending" || i.status === "draft")

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t.title}</h1>
        <div className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.totalRevenue}</CardTitle><TrendingUp className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalRevenue)}</div><p className="text-xs text-muted-foreground mt-1">{t.allAccounts}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.totalExpenses}</CardTitle><TrendingDown className="h-4 w-4 text-red-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalExpenses)}</div><p className="text-xs text-muted-foreground mt-1">{t.allAccounts}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.netBalance}</CardTitle><DollarSign className="h-4 w-4 text-blue-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalRevenue - totalExpenses)}</div><p className="text-xs text-muted-foreground mt-1">{t.availableFunds}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">{t.outstandingFees}</CardTitle><PiggyBank className="h-4 w-4 text-orange-600" /></CardHeader><CardContent><div className="text-2xl font-bold">{outstandingInvoices.length}</div><p className="text-xs text-muted-foreground mt-1">{t.pendingInvoices}</p></CardContent></Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-lg">{t.recentPayments}</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-4 font-medium">{t.description}</th>
                <th className="p-4 font-medium">{t.method}</th>
                <th className="p-4 font-medium">{t.amount}</th>
                <th className="p-4 font-medium">{t.date}</th>
              </tr>
            </thead>
            <tbody>
              {paymentsList.length === 0 ? (
                <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">{t.noPayments}</td></tr>
              ) : paymentsList.map((p: any, i: number) => (
                <tr key={i} className="border-b last:border-0 hover:bg-muted/50">
                  <td className="p-4 font-medium">{p.reference || p.payment_number || p.description || t.payment}</td>
                  <td className="p-4 text-muted-foreground">{p.payment_method || "—"}</td>
                  <td className="p-4 text-green-600">{formatCurrency(p.amount)}</td>
                  <td className="p-4 text-muted-foreground">{p.created_at ? new Date(p.created_at).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
