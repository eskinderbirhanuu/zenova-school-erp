"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { usePlatformAdminDashboard } from "@/hooks/queries";
import { pick, useLang } from "@/lib/i18n";
import {
  TrendingUp,
  Banknote,
  FileText,
  CheckCircle,
  Clock,
  Building2,
  DollarSign,
  ArrowUpDown,
  Layers,
} from "lucide-react";

const COPY = {
  en: {
    heading: "Platform Revenue",
    months: [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ],
    totalTransactions: "Total Transactions",
    currentMonth: "Current month",
    pendingFees: "Pending Fees",
    awaitingInvoicing: "Awaiting invoicing",
    invoicedFees: "Invoiced Fees",
    awaitingPayment: "Awaiting payment",
    paidFees: "Paid Fees",
    collected: "Collected",
    totalRevenue: "Total Revenue",
    allTimeThisMonth: "All time this month",
    schoolRankings: "School Rankings",
    colSchool: "School",
    colTransactions: "Transactions",
    colRevenue: "Revenue",
    noSchoolData: "No School Data",
    noDataDesc: "No transaction data available for the current month.",
  },
  am: {
    heading: "የመድረክ ገቢ",
    months: [
      "ጃንዩወሪ", "ፌብሩወሪ", "ማርች", "ኤፕሪል", "ሜይ", "ጁን",
      "ጁላይ", "ኦገስት", "ሴፕቴምበር", "ኦክቶበር", "ኖቬምበር", "ዲሴምበር",
    ],
    totalTransactions: "አጠቃላይ ግብይቶች",
    currentMonth: "የአሁኑ ወር",
    pendingFees: "በመጠባበቅ ላይ ያሉ ክፍያዎች",
    awaitingInvoicing: "ደረሰኝ ጥያቄ በመጠባበቅ ላይ",
    invoicedFees: "ደረሰኝ ጥያቄ የተላከላቸው ክፍያዎች",
    awaitingPayment: "ክፍያ በመጠባበቅ ላይ",
    paidFees: "የተከፈሉ ክፍያዎች",
    collected: "ተሰብስቧል",
    totalRevenue: "አጠቃላይ ገቢ",
    allTimeThisMonth: "በዚህ ወር በሙሉ",
    schoolRankings: "የትምህርት ቤቶች ደረጃ አሰጣጥ",
    colSchool: "ትምህርት ቤት",
    colTransactions: "ግብይቶች",
    colRevenue: "ገቢ",
    noSchoolData: "የትምህርት ቤት መረጃ የለም",
    noDataDesc: "ለአሁኑ ወር የግብይት መረጃ አልተገኘም።",
  },
  om: {
    heading: "Galii Piilaatfoormii",
    months: [
      "Amajjii", "Guraandhala", "Bitooteessa", "Elba", "Caamsaa", "Waxabajjii",
      "Adooleessa", "Hagayya", "Fuulbana", "Onkololeessa", "Sadaasa", "Muddee",
    ],
    totalTransactions: "Daldala Waliigalaa",
    currentMonth: "Ji'a ammaa",
    pendingFees: "Kaffaltii Eegaa Jiru",
    awaitingInvoicing: "Nagahee Gaafannoo Eegaa Jira",
    invoicedFees: "Kaffaltii Nagahee Gaafannoo",
    awaitingPayment: "Kaffaltii Eegaa Jira",
    paidFees: "Kaffaltii Kaffalame",
    collected: "Sassaabameera",
    totalRevenue: "Galii Waliigalaa",
    allTimeThisMonth: "Ji'a kana guutuu",
    schoolRankings: "Sadarkaa Manneen Barnootaa",
    colSchool: "Mana Barumsaa",
    colTransactions: "Daldala",
    colRevenue: "Galii",
    noSchoolData: "Daataa Mana Barumsaa Hin Jiru",
    noDataDesc: "Ji'a kanaaf daataan daldalaa hin jiru.",
  },
  ti: {
    heading: "ገቢ መድረኽ",
    months: [
      "ጃንዩወሪ", "ፌብሩወሪ", "ማርች", "ኤፕሪል", "ሜይ", "ጁን",
      "ጁላይ", "ኦገስት", "ሴፕተምበር", "ኦክቶበር", "ኖቬምበር", "ዲሴምበር",
    ],
    totalTransactions: "ጠቕላላ ግብይታት",
    currentMonth: "ህሉው ወር",
    pendingFees: "ኣብ ትጽቢት ዘለዉ ክፍሊታት",
    awaitingInvoicing: "ንደረሰኝ ዝጽበ",
    invoicedFees: "ዝተደረሰኑ ክፍሊታት",
    awaitingPayment: "ንክፍሊት ዝጽበ",
    paidFees: "ዝተኸፍሉ ክፍሊታት",
    collected: "ተኣኪቡ",
    totalRevenue: "ጠቕላላ ገቢ",
    allTimeThisMonth: "ኵሉ እዋን ኣብዚ ወርሒ",
    schoolRankings: "ደረጃ ኣብያተ ትምህርቲ",
    colSchool: "ቤት ትምህርቲ",
    colTransactions: "ግብይታት",
    colRevenue: "ገቢ",
    noSchoolData: "ሓበሬታ ቤት ትምህርቲ የለን",
    noDataDesc: "ንህሉው ወር ሓበሬታ ግብይት የለን።",
  },
};

export default function PlatformAdminPage() {
  const [lang] = useLang();
  const t = pick(COPY, lang);
  const { data: _dashboard, isLoading: loading } = usePlatformAdminDashboard();
  const dashboard = _dashboard as any;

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
        <Layers className="h-8 w-8 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">{t.heading}</h1>
          <p className="text-muted-foreground">
            {t.months[dashboard.month - 1]} {dashboard.year}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.totalTransactions}</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{dashboard?.total_transactions}</div>
            <p className="text-xs text-muted-foreground">{t.currentMonth}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.pendingFees}</CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              ETB {dashboard?.pending_fees.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">{t.awaitingInvoicing}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.invoicedFees}</CardTitle>
            <FileText className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">
              ETB {dashboard?.invoiced_fees.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">{t.awaitingPayment}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.paidFees}</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              ETB {dashboard?.paid_fees.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">{t.collected}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t.totalRevenue}</CardTitle>
            <DollarSign className="h-4 w-4 text-green-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">
              ETB {dashboard?.total_revenue.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">{t.allTimeThisMonth}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            {t.schoolRankings}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {dashboard?.school_rankings && dashboard.school_rankings.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left text-sm text-muted-foreground">
                    <th className="pb-3 font-medium">#</th>
                    <th className="pb-3 font-medium">{t.colSchool}</th>
                    <th className="pb-3 font-medium text-right">
                      <span className="inline-flex items-center gap-1">
                        <ArrowUpDown className="h-3 w-3" />
                        {t.colTransactions}
                      </span>
                    </th>
                    <th className="pb-3 font-medium text-right">
                      <span className="inline-flex items-center gap-1">
                        <Banknote className="h-3 w-3" />
                        {t.colRevenue}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.school_rankings.map((school: any, index: any) => (
                    <tr key={school.school_id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3">
                        <Badge
                          variant={index < 3 ? "default" : "outline"}
                          className={index === 0 ? "bg-yellow-100 text-yellow-800" : index === 1 ? "bg-gray-200 text-gray-800" : index === 2 ? "bg-orange-100 text-orange-800" : ""}
                        >
                          {index + 1}
                        </Badge>
                      </td>
                      <td className="py-3 font-medium">{school.school_name}</td>
                      <td className="py-3 text-right">{school.transactions}</td>
                      <td className="py-3 text-right font-medium">
                        ETB {school.revenue.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center">
              <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{t.noSchoolData}</h3>
              <p className="text-muted-foreground">
                {t.noDataDesc}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
