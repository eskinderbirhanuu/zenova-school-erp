"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import api from "@/services/api";
import { usePlatformDashboard } from "@/hooks/queries";
import {
  CreditCard,
  Receipt,
  TrendingUp,
  AlertCircle,
  CheckCircle,
  Clock,
  ExternalLink,
  FileText,
  Building2,
} from "lucide-react";
import { pick, useLang } from "@/lib/i18n";

const COPY = {
  en: {
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    title: "Platform Services",
    noCheckoutUrl: "No checkout URL returned",
    paymentFailed: "Failed to initialize payment",
    currentMonthTransactions: "Current Month Transactions",
    thisMonth: "This month",
    feePerTransaction: "Fee Per Transaction",
    platformCommission: "Platform commission",
    totalAmountDue: "Total Amount Due",
    pendingFees: "{count} pending fees",
    currentInvoice: "Current Invoice",
    transactions: "{count} transactions",
    redirecting: "Redirecting...",
    payNow: "Pay Now",
    noInvoiceYet: "No Invoice Yet",
    noInvoiceDesc: "An invoice will be generated at the end of the month based on your transaction volume.",
    invoiceHistory: "Invoice History",
    invoice: "Invoice",
    monthYear: "Month / Year",
    tableTransactions: "Transactions",
    totalAmount: "Total Amount",
    status: "Status",
    paidAt: "Paid At",
    paid: "paid",
    pending: "pending",
    invoiced: "invoiced",
    cancelled: "cancelled",
    noInvoicesYet: "No Invoices Yet",
    noInvoicesDesc: "Invoices will appear here once your first monthly billing cycle completes.",
  },
  am: {
    months: ["ጃንዋሪ", "ፌብሩዋሪ", "ማርች", "ኤፕሪል", "ሜይ", "ጁን", "ጁላይ", "ኦገስት", "ሴፕቴምበር", "ኦክቶበር", "ኖቬምበር", "ዲሴምበር"],
    title: "የመድረክ አገልግሎቶች",
    noCheckoutUrl: "የክፍያ ማያዣ አድራሻ አልተመለሰም",
    paymentFailed: "ክፍያን ማስጀመር አልተሳካም",
    currentMonthTransactions: "የዚህ ወር ግብይቶች",
    thisMonth: "በዚህ ወር",
    feePerTransaction: "በእያንዳንዱ ግብይት ክፍያ",
    platformCommission: "የመድረክ ኮሚሽን",
    totalAmountDue: "ጠቅላላ ዕዳ መጠን",
    pendingFees: "{count} በመጠባበቅ ላይ ያለ ክፍያ",
    currentInvoice: "የአሁኑ ደረሰኝ ጥያቄ",
    transactions: "{count} ግብይቶች",
    redirecting: "በማዞር ላይ...",
    payNow: "አሁን ክፈል",
    noInvoiceYet: "እስካሁን ደረሰኝ ጥያቄ የለም",
    noInvoiceDesc: "በወሩ መጨረሻ በግብይት መጠንዎ መሠረት ደረሰኝ ጥያቄ ይዘጋጃል።",
    invoiceHistory: "የደረሰኝ ጥያቄ ታሪክ",
    invoice: "ደረሰኝ ጥያቄ",
    monthYear: "ወር / ዓመት",
    tableTransactions: "ግብይቶች",
    totalAmount: "ጠቅላላ መጠን",
    status: "ሁኔታ",
    paidAt: "የተከፈለበት",
    paid: "ተከፍሏል",
    pending: "በመጠባበቅ ላይ",
    invoiced: "ደረሰኝ ተሰጥቷል",
    cancelled: "ተሰርዟል",
    noInvoicesYet: "እስካሁን ደረሰኝ ጥያቄዎች የሉም",
    noInvoicesDesc: "የመጀመሪያ ወርሃዊ የክፍያ ዑደትዎ ሲጠናቀቅ ደረሰኝ ጥያቄዎች እዚህ ይታያሉ።",
  },
  om: {
    months: ["Amajjii", "Guraandhala", "Bitooteessa", "Elba", "Caamsaa", "Waxabajjii", "Adooleessa", "Hagayya", "Fuulbana", "Onkololeessa", "Sadaasa", "Muddee"],
    title: "Tajaajila Waltajjii",
    noCheckoutUrl: "URL kaffaltii hin deebine",
    paymentFailed: "Kaffaltii eegaluun hin milkoofne",
    currentMonthTransactions: "Daldala Ji'a Ammaa",
    thisMonth: "Ji'a kana",
    feePerTransaction: "Kaffaltii Daldala Tokkoo",
    platformCommission: "Komishinii waltajjii",
    totalAmountDue: "Waliigala Maallaqa Kaffalamu",
    pendingFees: "Kaffaltii {count} eegaa jiru",
    currentInvoice: "Nagahee Gaafannoo Ammaa",
    transactions: "Daldala {count}",
    redirecting: "Qajeelchaa jira...",
    payNow: "Amma Kaffali",
    noInvoiceYet: "Ammaaf Nagaheen Hin Jiru",
    noInvoiceDesc: "Ji'a dhumarratti hamma daldala keessan irratti hundaa'uun nagaheen ni uumama.",
    invoiceHistory: "Seenaa Nagahee",
    invoice: "Nagahee",
    monthYear: "Ji'a / Waggaa",
    tableTransactions: "Daldala",
    totalAmount: "Waliigala Maallaqaa",
    status: "Haala",
    paidAt: "Yeroo Kaffalame",
    paid: "Kaffalameera",
    pending: "Eegaa jira",
    invoiced: "Nagaheen ba'ee jira",
    cancelled: "Haqameera",
    noInvoicesYet: "Ammaaf Nagaheewwan Hin Jiru",
    noInvoicesDesc: "Yeroo marsaa kaffaltii ji'aa keessan isa duraa xumuramu, nagaheewwan asitti mul'atu.",
  },
  ti: {
    months: ["ጃንዩወሪ", "ፌብሩወሪ", "ማርች", "ኤፕሪል", "ሜይ", "ጁን", "ጁላይ", "ኦገስት", "ሴፕተምበር", "ኦክቶበር", "ኖቬምበር", "ዲሴምበር"],
    title: "ኣገልግሎታት መድረኽ",
    noCheckoutUrl: "URL ክፍሊት ኣይተመለሰን",
    paymentFailed: "ክፍሊት ንምጅማር ኣይተሳኸየን",
    currentMonthTransactions: "ግብይታት ህሉው ወር",
    thisMonth: "ኣብዚ ወርሒ",
    feePerTransaction: "ክፍሊት ንሓደ ግብይቲ",
    platformCommission: "ኮሚሽን መድረኽ",
    totalAmountDue: "ጠቕላላ ዝክፈል መጠን",
    pendingFees: "{count} ኣብ ትጽቢት ዘለዉ ክፍሊታት",
    currentInvoice: "ህሉው ደረሰኝ",
    transactions: "{count} ግብይታት",
    redirecting: "ትመሓላለፍ ኣሎ...",
    payNow: "ሕጂ ክፈል",
    noInvoiceYet: "ክሳብ ሕጂ ደረሰኝ የለን",
    noInvoiceDesc: "ኣብ መወዳእታ ወርሒ ብመጠን ግብይትኩም መሰረት ደረሰኝ ክውጽእ እዩ።",
    invoiceHistory: "ታሪኽ ደረሰናት",
    invoice: "ደረሰኝ",
    monthYear: "ወርሒ / ዓመት",
    tableTransactions: "ግብይታት",
    totalAmount: "ጠቕላላ መጠን",
    status: "ኩነታት",
    paidAt: "ዝተኸፍለሉ",
    paid: "ተኸፊሉ",
    pending: "ኣብ ትጽቢት",
    invoiced: "ተደረሰኑ",
    cancelled: "ተሰረዘ",
    noInvoicesYet: "ክሳብ ሕጂ ደረሰናት የለዉን",
    noInvoicesDesc: "ደረሰናት እዚ ክረኣዩ እዮም ምስቲ ቀዳማይ ወርሓዊ ዑደት ክፍሊትኩም ምስ ተወድኤ።",
  },
};

export default function PlatformServicesPage() {
  const { data: _dashboard, isLoading: loading } = usePlatformDashboard();
  const dashboard = _dashboard as any;
  const [lang] = useLang();
  const t = pick(COPY, lang);
  const [paying, setPaying] = useState(false);
  const statusLabel = (status: string) => {
    const labels: Record<string, string> = {
      paid: t.paid,
      pending: t.pending,
      invoiced: t.invoiced,
      cancelled: t.cancelled,
    };
    return labels[status] ?? status;
  };;

  const handlePayNow = async (invoiceId: string) => {
    setPaying(true);
    try {
      const response = await api.post(`/platform/invoice/${invoiceId}/pay`);
      const { checkout_url } = response.data;
      if (checkout_url) {
        window.location.assign(checkout_url);
      } else {
        toast({ title: t.noCheckoutUrl, variant: "destructive" });
      }
    } catch {
      toast({ title: t.paymentFailed, variant: "destructive" });
    } finally {
      setPaying(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      paid: "bg-green-100 text-green-800",
      pending: "bg-blue-100 text-blue-800",
      invoiced: "bg-yellow-100 text-yellow-800",
      cancelled: "bg-red-100 text-red-800",
    };
    return colors[status] || "bg-gray-100 text-gray-800";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-8">
        <Building2 className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">{t.title}</h1>
          <p className="text-muted-foreground">
            {t.months[dashboard.current_month - 1]} {dashboard.current_year}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.currentMonthTransactions}</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboard?.transactions_this_month}</div>
            <p className="text-xs text-muted-foreground">{t.thisMonth}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.feePerTransaction}</CardTitle>
            <CreditCard className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">ETB {dashboard?.platform_fee_per_transaction}</div>
            <p className="text-xs text-muted-foreground">{t.platformCommission}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.totalAmountDue}</CardTitle>
            <Receipt className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              ETB {dashboard?.total_due.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              {t.pendingFees.replace("{count}", String(dashboard?.pending_fees ?? 0))}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Current Invoice */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>{t.currentInvoice}</CardTitle>
        </CardHeader>
        <CardContent>
          {dashboard?.current_invoice ? (
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{dashboard.current_invoice.invoice_number}</span>
                  <Badge className={getStatusBadge(dashboard.current_invoice.status)}>
                    {statusLabel(dashboard.current_invoice.status)}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {t.transactions.replace("{count}", String(dashboard.current_invoice.transaction_count))}
                </p>
              </div>
              <div className="text-right space-y-2">
                <div className="text-lg font-bold">
                  ETB {dashboard.current_invoice.total_amount.toLocaleString()}
                </div>
                {dashboard.current_invoice.status === "pending" && (
                  <Button
                    size="sm"
                    onClick={() => handlePayNow(dashboard.current_invoice!.id)}
                    disabled={paying}
                  >
                    {paying ? t.redirecting : t.payNow}
                    <ExternalLink className="h-4 w-4 ml-2" />
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center">
              <Receipt className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t.noInvoiceYet}</h3>
              <p className="text-muted-foreground">
                {t.noInvoiceDesc}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Invoice History */}
      <Card>
        <CardHeader>
          <CardTitle>{t.invoiceHistory}</CardTitle>
        </CardHeader>
        <CardContent>
          {dashboard?.invoice_history && dashboard.invoice_history.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm text-muted-foreground">
                    <th className="pb-3 font-medium">{t.invoice}</th>
                    <th className="pb-3 font-medium">{t.monthYear}</th>
                    <th className="pb-3 font-medium text-right">{t.tableTransactions}</th>
                    <th className="pb-3 font-medium text-right">{t.totalAmount}</th>
                    <th className="pb-3 font-medium">{t.status}</th>
                    <th className="pb-3 font-medium">{t.paidAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.invoice_history.map((inv: any) => (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className="py-3 font-medium">{inv.invoice_number}</td>
                      <td className="py-3">
                        {t.months[inv.month - 1]} {inv.year}
                      </td>
                      <td className="py-3 text-right">{inv.transaction_count}</td>
                      <td className="py-3 text-right font-medium">
                        ETB {inv.total_amount.toLocaleString()}
                      </td>
                      <td className="py-3">
                        <Badge className={getStatusBadge(inv.status)}>
                          {inv.status === "paid" ? (
                            <CheckCircle className="h-3 w-3 mr-1 inline" />
                          ) : inv.status === "pending" ? (
                            <Clock className="h-3 w-3 mr-1 inline" />
                          ) : (
                            <AlertCircle className="h-3 w-3 mr-1 inline" />
                          )}
                          {statusLabel(inv.status)}
                        </Badge>
                      </td>
                      <td className="py-3 text-sm text-muted-foreground">
                        {inv.paid_at
                          ? new Date(inv.paid_at).toLocaleDateString()
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center">
              <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t.noInvoicesYet}</h3>
              <p className="text-muted-foreground">
                {t.noInvoicesDesc}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
