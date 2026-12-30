"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import api from "@/services/api";
import { useParentPaymentsDashboard } from "@/hooks/queries";
import { useFeatures } from "@/hooks/use-features";
const COPY = {
  en: {
    title: "Payment Center", totalOutstanding: "Total Outstanding", across: "Across all children",
    totalPaid: "Total Paid", thisYear: "This academic year", children: "Children", enrolled: "Enrolled students",
    invoices: "Invoices", history: "Payment History", kids: "Children",
    outstandingInvoices: "Outstanding Invoices", payNow: "Pay Now", makePayment: "Make Payment",
    amount: "Amount (ETB)", method: "Payment Method", proceed: "Proceed to Payment",
    comingSoon: "Chapa — Coming Soon", telebirr: "Telebirr", cbe: "CBE Birr", cash: "Cash", bank: "Bank Transfer",
    totalFees: "Total Fees", paid: "Paid", outstanding: "Outstanding", viewDetails: "View Details",
    amountDue: "Amount due", receiptDownloaded: "Receipt downloaded.",
    receiptFailed: "Failed to download receipt",
    chapaSoon: "Chapa is coming soon — please use another method.",
    amountInvalid: "Enter a valid payment amount before continuing.",
    sessionFailed: "Failed to create payment session",
    comingSoonMethod: "Coming soon: {method} payments. Check back later.",
    due: "Due {date}", receipt: "Receipt", payNowMobile: "Pay now",
  },
  am: {
    title: "የክፍያ ማዕከል", totalOutstanding: "ጠቅላላ ቀሪ ዕዳ", across: "በሁሉም ልጆች",
    totalPaid: "ጠቅላላ የተከፈለ", thisYear: "በዚህ የትምህርት ዓመት", children: "ልጆች", enrolled: "የተመዘገቡ ተማሪዎች",
    invoices: "ደረሰኞች", history: "የክፍያ ታሪክ", kids: "ልጆች",
    outstandingInvoices: "ያልተከፈሉ ደረሰኞች", payNow: "አሁን ክፈል", makePayment: "ክፍያ ፈጽም",
    amount: "መጠን (ብር)", method: "የክፍያ ዘዴ", proceed: "ወደ ክፍያ ቀጥል",
    comingSoon: "Chapa — በቅርቡ ይመጣል", telebirr: "ቴሌብር", cbe: "CBE ብር", cash: "ጥሬ ገንዘብ", bank: "የባንክ ዝውውር",
    totalFees: "ጠቅላላ ክፍያ", paid: "የተከፈለ", outstanding: "ቀሪ", viewDetails: "ዝርዝር ተመልከት",
    amountDue: "የሚከፈል መጠን", receiptDownloaded: "ደረሰኙ ወርዷል።",
    receiptFailed: "ደረሰኙን ማውረድ አልተሳካም",
    chapaSoon: "Chapa በቅርቡ ይመጣል — እባክዎ ሌላ ዘዴ ይጠቀሙ።",
    amountInvalid: "ከመቀጠልዎ በፊት ትክክለኛ የክፍያ መጠን ያስገቡ።",
    sessionFailed: "የክፍያ ክፍለ ጊዜ መፍጠር አልተሳካም",
    comingSoonMethod: "በቅርቡ ይመጣል: የ{method} ክፍያዎች። በኋላ ይመልከቱ።",
    due: "መጨረሻ ቀን {date}", receipt: "ደረሰኝ", payNowMobile: "አሁን ክፈል",
  },
  om: {
    title: "Giddu-gala Kaffaltii", totalOutstanding: "Kaffaltii Hafe Waliigalaa", across: "Ijoollota hunda keessatti",
    totalPaid: "Kaffaltii Waliigalaa", thisYear: "Waggaa barnootaa kana keessatti", children: "Ijoollee", enrolled: "Barattoota galmaa'an",
    invoices: "Nagahee", history: "Seenaa Kaffaltii", kids: "Ijoollee",
    outstandingInvoices: "Nagahee Hin Kaffalamne", payNow: "Amma Kaffali", makePayment: "Kaffaltii Raawwadhu",
    amount: "Baay'ina (ETB)", method: "Mala Kaffaltii", proceed: "Gara Kaffaltiitti itti fufi",
    comingSoon: "Chapa — Dhihoo dhufa", telebirr: "Telebirr", cbe: "CBE Birr", cash: "Maallaqa harkaa", bank: "Dabarsa Baankii",
    totalFees: "Kaffaltii Waliigalaa", paid: "Kaffalame", outstanding: "Hafe", viewDetails: "Bal'ina ilaali",
    amountDue: "Baay'ina kaffalamu", receiptDownloaded: "Nagaheen buufateera.",
    receiptFailed: "Nagahee buusuu hin dandeenye",
    chapaSoon: "Chapa dhihoo dhufa — maaloo mala biraa fayyadamaa.",
    amountInvalid: "Itti fufuun dura baay'ina kaffaltii sirrii galchaa.",
    sessionFailed: "Yeroo kaffaltii uumuu hin dandeenye",
    comingSoonMethod: "Dhihoo dhufa: kaffaltii {method}. Booda deebi'ii ilaalaa.",
    due: "Guyyaa dhumaa {date}", receipt: "Nagahee", payNowMobile: "Amma Kaffali",
  },
  ti: {
    title: "ማእከል ክፍሊት", totalOutstanding: "ጠቕላላ ቀሪ", across: "ኣብ ኩሎም ቆልዑ",
    totalPaid: "ጠቕላላ ዝተኸፍለ", thisYear: "ኣብዚ ዓመት ትምህርቲ", children: "ቆልዑ", enrolled: "ዝተመዝገቡ ተማሃሮ",
    invoices: "ደረሰናት", history: "ታሪኽ ክፍሊት", kids: "ቆልዑ",
    outstandingInvoices: "ዘይተኸፍሉ ደረሰናት", payNow: "ሕጂ ክፈል", makePayment: "ክፍሊት ፈጽም",
    amount: "መጠን (ETB)", method: "ኣገባብ ክፍሊት", proceed: "ናብ ክፍሊት ቀጽል",
    comingSoon: "Chapa — ቀልጢፉ ይመጽእ", telebirr: "ቴለብር", cbe: "CBE ብር", cash: "ጥረ ገንዘብ", bank: "ዝውውር ባንክ",
    totalFees: "ጠቕላላ ክፍሊታት", paid: "ተኸፊሉ", outstanding: "ቀሪ", viewDetails: "ዝርዝር ተዕለቕ",
    amountDue: "ዝክፈል መጠን", receiptDownloaded: "ደረሰኝ ተወሪዱ።",
    receiptFailed: "ደረሰኝ ንምውራድ ኣይተሳኸየን",
    chapaSoon: "Chapa ቀልጢፉ ይመጽእ — በጃኹም ካልእ ኣገባብ ተጠቐሙ።",
    amountInvalid: "ቅድሚ ምቕጻል ቅኑዕ መጠን ክፍሊት ኣእትዉ።",
    sessionFailed: "ክፍለ ግዜ ክፍሊት ምፍጣር ኣይተሳኸየን",
    comingSoonMethod: "ቀልጢፉ ይመጽእ: ክፍሊታት {method}። ዳሕራይ ተመሊስኩም ርአዩ።",
    due: "መዓልቲ ክፍሊት {date}", receipt: "ደረሰኝ", payNowMobile: "ሕጂ ክፈል",
  },
}


import {
  TrendingUp,
  TrendingDown,
  CheckCircle,
  Download,
  ArrowRight,
  Users,
} from "lucide-react";
import { pick, useLang } from "@/lib/i18n"


interface ChildBalance {
  id: string;
  name: string;
  student_id: string;
  total_fees: number;
  paid_amount: number;
  outstanding_balance: number;
}

interface PaymentHistory {
  id: string;
  amount: number;
  method: string;
  date: string;
  status: string;
  receipt_id: string | null;
  receipt_number: string | null;
}

interface Invoice {
  id: string;
  student_id: string;
  invoice_number: string;
  student_name: string;
  total_amount: number;
  paid_amount: number;
  balance: number;
  status: string;
  due_date: string;
  lines: { description: string; amount: number }[];
}

interface DashboardData {
  parent_id: string;
  total_outstanding: number;
  total_paid: number;
  children: ChildBalance[];
  payment_history: PaymentHistory[];
  recent_invoices: Invoice[];
}

export default function ParentPaymentsPage() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [activeTab, setActiveTab] = useState("invoices");
  const router = useRouter();
  const { data: _dashboard, isLoading: loading } = useParentPaymentsDashboard();
  const { isChapaEnabled } = useFeatures();
  const dashboard = _dashboard as DashboardData | null;
  const [, setSelectedInvoice] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("telebirr");

  const handlePayNow = async (invoice: Invoice) => {
    if (paymentMethod === "chapa" && !isChapaEnabled) {
      toast({ title: t.chapaSoon });
      return;
    }

    if (paymentMethod === "chapa") {
      // §10.31: no silent fallback — a bad input must stop the checkout,
      // not quietly bill the full invoice balance.
      const amount = parseFloat(paymentAmount);
      if (Number.isNaN(amount) || amount <= 0) {
        toast({ title: t.amountInvalid, variant: "destructive" });
        return;
      }
      try {
        const sessionRes = await api.post("/parent-payments/create-session", null, {
          params: {
            student_id: invoice.student_id,
            amount,
            payment_method: paymentMethod,
            invoice_id: invoice.id,
          },
        });

        const { session_id } = sessionRes.data;

        const initRes = await api.post(`/parent-payments/chapa/initialize?session_id=${session_id}`);
        const { checkout_url } = initRes.data;

        if (checkout_url) {
          window.location.assign(checkout_url);
        }
      } catch {
        toast({ title: t.sessionFailed, variant: "destructive" });
      }
      return;
    }

    toast({ title: t.comingSoonMethod.replace("{method}", paymentMethod) });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">{t.title}</h1>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.totalOutstanding}</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600 tabular-nums">
              ETB {dashboard?.total_outstanding.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">{t.across}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.totalPaid}</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              ETB {dashboard?.total_paid.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">{t.thisYear}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.children}</CardTitle>
            <Users className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboard?.children.length}</div>
            <p className="text-xs text-muted-foreground">{t.enrolled}</p>
          </CardContent>

        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="invoices">{t.invoices}</TabsTrigger>
          <TabsTrigger value="history">{t.history}</TabsTrigger>
          <TabsTrigger value="children">{t.kids}</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices">
          <Card>
            <CardHeader>
              <CardTitle>{t.outstandingInvoices}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dashboard?.recent_invoices.map((invoice: any) => (
                  <div
                    key={invoice.id}
                    className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{invoice.invoice_number}</span>
                        <StatusBadge status={invoice.status} />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {invoice.student_name} • {t.due.replace("{date}", new Date(invoice.due_date).toLocaleDateString())}
                      </p>
                      <div className="text-sm">
                        {invoice.lines.map((line: any, idx: number) => (
                          <span key={idx} className="text-muted-foreground">
                            {line.description}: ETB {line.amount.toLocaleString()}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-right space-y-2">
                      <div className="text-lg font-bold tabular-nums">
                        ETB {invoice.balance.toLocaleString()}
                      </div>
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button size="sm" onClick={() => { setSelectedInvoice(invoice); setPaymentAmount(String(invoice.balance)); }}>
                            {t.payNow}
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>{t.makePayment}</DialogTitle>
                          </DialogHeader>
                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <label className="text-sm font-medium">{t.amount}</label>
                              <input
                                type="number"
                                className="w-full p-2 border rounded"
                                defaultValue={invoice.balance}
                                onChange={(e) => setPaymentAmount(e.target.value)}
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-sm font-medium">{t.method}</label>
                              <select
                                className="w-full p-2 border rounded"
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value)}
                              >
                                {isChapaEnabled ? (
                                  <option value="chapa">Chapa</option>
                                ) : (
                                  <option value="chapa" disabled>{t.comingSoon}</option>
                                )}
                                <option value="telebirr">{t.telebirr}</option>
                                <option value="cbe">{t.cbe}</option>
                                <option value="cash">{t.cash}</option>
                                <option value="bank">{t.bank}</option>
                              </select>
                            </div>
                            <Button
                              className="w-full"
                              onClick={() => handlePayNow(invoice)}
                            >
                              {t.proceed}
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>{t.history}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {dashboard?.payment_history.map((payment: any) => (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between p-4 border rounded-lg"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-600" />
                        <span className="font-medium">
                          <span className="tabular-nums">ETB {payment.amount.toLocaleString()}</span>
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {payment.method} • {new Date(payment.date).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {payment.receipt_id && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            try {
                              // §10.31: PDF endpoint — download as blob.
                              const res = await api.get(
                                `/parent-payments/receipts/${payment.receipt_id}/download`,
                                { responseType: "blob" },
                              );
                              const url = URL.createObjectURL(res.data as Blob);
                              const a = document.createElement("a");
                              a.href = url;
                              a.download = `receipt_${payment.receipt_id}.pdf`;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              URL.revokeObjectURL(url);
                              toast({ title: t.receiptDownloaded });
                            } catch {
                              toast({ title: t.receiptFailed, variant: "destructive" });
                            }
                          }}
                        >
                          <Download className="h-4 w-4 mr-1" />
                          {t.receipt}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="children">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {dashboard?.children.map((child: any) => (
              <Card key={child.id}>
                <CardHeader>
                  <CardTitle>{child.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">{t.totalFees}</span>
                    <span className="font-medium">
                      ETB {child.total_fees.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">{t.paid}</span>
                    <span className="font-medium text-green-600">
                      ETB {child.paid_amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">{t.outstanding}</span>
                    <span className="font-medium text-red-600">
                      ETB {child.outstanding_balance.toLocaleString()}
                    </span>
                  </div>
                  <Button
                    className="w-full"
                    onClick={() => router.push("/parent/children")}
                  >
                    {t.viewDetails}
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Sticky primary action (mobile): one obvious next step when money is due */}
      {dashboard && dashboard.total_outstanding > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur supports-[backdrop-filter]:bg-card/80 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-muted-foreground">{t.amountDue}</p>
              <p className="text-lg font-bold leading-tight text-red-600 tabular-nums">
                ETB {dashboard.total_outstanding.toLocaleString()}
              </p>
            </div>
            <Button
              onClick={() => { setActiveTab("invoices"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              className="min-w-[120px]"
            >
              <ArrowRight className="mr-1 h-4 w-4" /> {t.payNowMobile}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
