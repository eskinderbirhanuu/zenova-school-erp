"use client"

import { ArrowUpCircle, Info } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { useUpdateStatus } from "@/hooks/queries"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    unreachablePrefix: "Could not check for updates: {message}. Your school keeps running on",
    unreachableSuffix: ".",
    latestAvailable: "ZENOVA {version} is available",
    requiredSuffix: " — required",
    runsPrefix: "This server runs",
    runsSuffix: ". Updates are installed by your IT operator: back up the database, run migrations, deploy, then verify the health checks — with a rollback if anything fails.",
    packageSize: "Package size: {size} MB",
  },
  am: {
    unreachablePrefix: "ዝማኔዎችን ማረጋገጥ አልተቻለም፦ {message}። ትምህርት ቤትዎ በ",
    unreachableSuffix: " ላይ መስራቱን ይቀጥላል።",
    latestAvailable: "ZENOVA {version} ይገኛል",
    requiredSuffix: " — አስፈላጊ",
    runsPrefix: "ይህ አገልጋይ",
    runsSuffix: "ን ያሰራል። ዝማኔዎች የሚጫኑት በእርስዎ IT ኦፕሬተር ነው፦ ዳታቤዙን ያስቀምጡ፣ ማይግሬሽኖችን ያስኪዱ፣ ያሰማሩ፣ ከዚያ የጤና ምርመራዎችን ያረጋግጡ — ማንኛውም ነገር ካልተሳካ ወደ ኋላ ይመልሱ።",
    packageSize: "የጥቅል መጠን፦ {size} MB",
  },
  om: {
    unreachablePrefix: "Haaromsa mirkaneessuun hin danda'amne: {message}. Manneen barnootaa keessan itti fufaaniif",
    unreachableSuffix: " irratti.",
    latestAvailable: "ZENOVA {version} ni argama",
    requiredSuffix: " — barbaachisa",
    runsPrefix: "Kaadimni kun",
    runsSuffix: "tiin hojjeta. Haaromsi IT ooperaator keessaniin ni kaa'ama: kuusaa deetaa duubatti deebisaa, migrations fiigsiisaa, maxxansaa, sana booda qorannoo fayyaa mirkaneessaa — waan tokko yoo badde deebii duubaa godhaa.",
    packageSize: "Guddina paakejii: {size} MB",
  },
  ti: {
    unreachablePrefix: "ንምሕዳስ ምፍታሽ ኣይከኣለን፦ {message}። ቤት ትምህርትካ ኣብ",
    unreachableSuffix: " ይቕጽል።",
    latestAvailable: "ZENOVA {version} ይርከብ",
    requiredSuffix: " — ኣድላዪ",
    runsPrefix: "እዚ ሰርቨር",
    runsSuffix: " ይሰርሕ። ምሕዳሳት ብኦፕሬተር IT ይጽዓኑ፦ ዳታቤዝ ኣቐምጥ፣ ማይግሬሽን ኣስኪድ፣ ኣቀማምጥ፣ ደሓር መርመራታት ጥዕና ኣረጋግጽ — ዝኾነ ነገር እንተ ኣልቀወ ንድሕሪት ተመለስ።",
    packageSize: "ዓቐን ፓኬጅ፦ {size} MB",
  },
}

/**
 * Deployment freshness notice for school admins.
 *
 * The school asks its Control Center which release is current; installing is
 * still an operator action (backup, migrate, health check, roll back on
 * failure), so this only ever informs. It renders nothing in the normal case —
 * when there is no Control Center, or the school is already on the latest
 * release — so it cannot become noise on a settings page.
 */
export function UpdateBanner() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const { data, isError } = useUpdateStatus()

  if (isError || !data) return null

  if (!data.update_available) {
    // Silence is the expected default; only surface a *problem* to report.
    if (data.configured === false) return null
    if (data.message && data.message.toLowerCase().includes("unreachable")) {
      return (
        <Card className="border-dashed">
          <CardContent className="flex items-start gap-3 pt-6 text-sm text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {t.unreachablePrefix.replace("{message}", data.message)}{" "}
              <span className="font-mono">{data.current_version}</span>{t.unreachableSuffix}
            </span>
          </CardContent>
        </Card>
      )
    }
    return null
  }

  return (
    <Card className="border-2 border-dashed border-amber-500/40 bg-amber-500/5">
      <CardContent className="flex flex-col gap-2 pt-6">
        <div className="flex items-start gap-3">
          <ArrowUpCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="flex-1 space-y-1">
            <p className="text-sm font-medium">
              {t.latestAvailable.replace("{version}", data.latest_version ?? "")}
              {data.is_mandatory ? t.requiredSuffix : ""}
            </p>
            <p className="text-sm text-muted-foreground">
              {t.runsPrefix} <span className="font-mono">{data.current_version}</span>{t.runsSuffix}
            </p>
            {data.changelog ? (
              <p className="whitespace-pre-line text-sm text-muted-foreground">{data.changelog}</p>
            ) : null}
            {data.file_size ? (
              <p className="text-xs text-muted-foreground">
                {t.packageSize.replace("{size}", (data.file_size / (1024 * 1024)).toFixed(1))}
              </p>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
