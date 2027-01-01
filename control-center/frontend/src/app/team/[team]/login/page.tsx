"use client"

import { FormEvent, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { LanguageSwitch } from "@/app/components/LanguageSwitch"
import { pick, useLang } from "@/lib/i18n"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001/api/v1"
const TOKEN_KEY = "cc_token"

const TEAM_TITLES: Record<string, Record<string, string>> = {
  finance: { en: "Finance", am: "ፋይናንስ", om: "Faayinaansii", ti: "ፋይናንስ" },
  printing: { en: "Printing", am: "ህትመት", om: "Maxxansaa", ti: "ሕትመት" },
  support: { en: "Support", am: "ድጋፍ", om: "Deeggarsa", ti: "ደገፍ" },
  operations: { en: "Operations", am: "ክንውን", om: "Hojii", ti: "ስራሕ" },
  sales: { en: "Sales", am: "ሽያጭ", om: "Gurgurtaa", ti: "ሽያጥ" },
  developer: { en: "Developer", am: "ገንቢ", om: "Ijaaraa", ti: "ኣማራጺ" },
  director: { en: "Director", am: "ዳይሬክተር", om: "Daayirektara", ti: "ዳይሬክተር" },
  manager: { en: "Manager", am: "ማናጀር", om: "Bulchaa", ti: "ማናጀር" },
}

const COPY = {
  en: {
    unknownTeam: "Unknown team", unknownTeamBody: "That team page does not exist.",
    goConsole: "Go to the console", portal: "ZENOVA Control Center — {team} portal",
    teamTitle: "{team} team", email: "Email", password: "Password",
    totp: "Authenticator code (6 digits)", totpFirst: " — leave empty on first login",
    invalid: "Invalid credentials", totpRequired: "Enter the 6-digit code from your authenticator app.",
    finishSetup: "Finish your first-login setup in the main console, then sign in here.",
    unreachable: "Cannot reach the Control Center server. Check your connection.",
    signingIn: "Signing in...", signIn: "Sign in to {team}",
    ownerHint: "Owner or admin?", useConsole: "Use the main console",
  },
  am: {
    unknownTeam: "ያልታወቀ ቡድን", unknownTeamBody: "ይህ የቡድን ገጽ የለም።",
    goConsole: "ወደ ማዕከሉ ይሂዱ", portal: "ZENOVA የቁጥጥር ማዕከል — የ{team} ፖርታል",
    teamTitle: "የ{team} ቡድን", email: "ኢሜይል", password: "የይለፍ ቃል",
    totp: "የአረጋጋጭ ኮድ (6 አሃዝ)", totpFirst: " — በመጀመሪያ መግቢያ ባዶ ይተውት",
    invalid: "የተሳሳተ መረጃ", totpRequired: "ከአረጋጋጭ መተግበሪያዎ የተገኘውን ባለ 6 አሃዝ ኮድ ያስገቡ።",
    finishSetup: "የመጀመሪያ መግቢያ ማዋቀርዎን በዋናው ማዕከል ያጠናቅቁ፤ ከዚያ እዚህ ይግቡ።",
    unreachable: "የቁጥጥር ማዕከል አገልጋዩ ላይደረስበት አይቻልም። ግንኙነትዎን ያረጋግጡ።",
    signingIn: "በመግባት ላይ...", signIn: "ወደ {team} ይግቡ",
    ownerHint: "ባለቤት ወይም አስተዳዳሪ?", useConsole: "ዋናውን ማዕከል ይጠቀሙ",
  },
  om: {
    unknownTeam: "Gareen hin beekamu", unknownTeamBody: "Fuulli garee sanaa hin jiru.",
    goConsole: "Gara giddu-galaatti deemi", portal: "ZENOVA Giddu-gala To'annoo — portaalii {team}",
    teamTitle: "Garee {team}", email: "Imeelii", password: "Jecha Darbii",
    totp: "Koodii mirkaneessaa (lakkoofsa 6)", totpFirst: " — yeroo jalqabaaf duwwaa dhiisi",
    invalid: "Odeeffannoon dogoggoraa", totpRequired: "Koodii lakkoofsa 6 app mirkaneessaa keessan irraa galchaa.",
    finishSetup: "Qindaa'ina seensa jalqabaa keessan giddu-gala murameessa keessatti xumuraatii asitti seenaa.",
    unreachable: "Seervara giddu-gala to'annoo hin dhaqqabamu. Walitti hidhamiinsa keessan ilaalaa.",
    signingIn: "Seenaa jira...", signIn: "Gara {team} seeni",
    ownerHint: "Abbaa yookaan bulchaa?", useConsole: "Giddu-gala murameessa fayyadami",
  },
  ti: {
    unknownTeam: "ዘይተፈልጠ ጋንታ", unknownTeamBody: "እቲ ገጽ ናይቲ ጋንታ ኣይፈልጥን እዩ።",
    goConsole: "ናብ ማእከል ኪድ", portal: "ZENOVA ማእከል ቁጽጽር — ፖርታል {team}",
    teamTitle: "ጋንታ {team}", email: "ኢመይል", password: "ቃል መእተዊ",
    totp: "ኮድ መረጋገጺ (6 ኣሃዝ)", totpFirst: " — ኣብ ቀዳማይ ኣተዓባብያ ባዶ ግበሮ",
    invalid: "ዘይቅኑዕ መረዳእታ", totpRequired: "ካብ ኣፕሊከሽን መረጋገጺኻ ናይ 6 ኣሃዝ ኮድ ኣእቱ።",
    finishSetup: "ናይ ቀዳማይ ኣተዓባብያ ምድላውካ ኣብቲ ቀንዲ ማእከል ወድኣዮ፣ ደሓር ኣብዚ ኣእቱ።",
    unreachable: "ናብ ሰርቨር ማእከል ቁጽጽር ምብጻሕ ኣይተኻእለን። ትስሕርትካ ኣረጋግጽ።",
    signingIn: "ኣብ ምእታው ኣሎ...", signIn: "ናብ {team} ኣእቱ",
    ownerHint: "ባለቤት ወይ ኣዳማይስትራተር?", useConsole: "ቀንዲ ማእከል ተጠቐም",
  },
}

/**
 * Team login entry. The same hardened flow as the main console (password, then
 * MFA), but the request carries the team so an account of another team is
 * refused with the same message as a wrong password.
 */
export default function TeamLoginPage() {
  const params = useParams<{ team: string }>()
  const router = useRouter()
  const team = String(params?.team || "").toLowerCase()
  const title = TEAM_TITLES[team]

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totp, setTotp] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [needsTotp, setNeedsTotp] = useState(false)
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const teamName = title ? (TEAM_TITLES[team]?.[lang] ?? title) : ""

  if (!title) {
    return (
      <main className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">{t.unknownTeam}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t.unknownTeamBody} <Link className="underline" href="/">{t.goConsole}</Link>
        </p>
      </main>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          team,
          totp_code: totp || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail = typeof data?.detail === "string" ? data.detail : t.invalid
        if (/authenticator code required/i.test(detail)) {
          setNeedsTotp(true)
          setError(t.totpRequired)
        } else {
          setError(detail)
        }
        return
      }
      if (data?.next_step && data.next_step !== "done") {
        setError(t.finishSetup)
        return
      }
      if (data?.access_token) {
        localStorage.setItem(TOKEN_KEY, data.access_token)
        router.push(`/team/${team}`)
      }
    } catch {
      setError(t.unreachable)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-md p-8">
      <div className="mb-4 flex justify-end"><LanguageSwitch /></div>
      <h1 className="text-2xl font-semibold">{t.teamTitle.replace("{team}", teamName)}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t.portal.replace("{team}", teamName)}</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium" htmlFor="team-email">
          {t.email}
          <input
            id="team-email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium" htmlFor="team-password">
          {t.password}
          <input
            id="team-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium" htmlFor="team-totp">
          {t.totp}{needsTotp ? "" : t.totpFirst}
          <input
            id="team-totp"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={totp}
            onChange={(e) => setTotp(e.target.value)}
            className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {busy ? t.signingIn : t.signIn.replace("{team}", teamName)}
        </button>
      </form>

      <p className="mt-4 text-xs text-muted-foreground">
        {t.ownerHint} <Link className="underline" href="/">{t.useConsole}</Link>.
      </p>
    </main>
  )
}
