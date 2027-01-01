/** Shared relative-time formatter for list rows and feeds (dedupes per-page copies). */
export type TimeAgoTranslate = (key: string, vars?: Record<string, string | number>) => string

const ENGLISH: Record<string, string> = {
  "just now": "just now",
  "{n}m ago": "{n}m ago",
  "{n}h ago": "{n}h ago",
  "{n}d ago": "{n}d ago",
}

function englishT(key: string, vars?: Record<string, string | number>): string {
  let message = ENGLISH[key] ?? key
  if (vars) for (const [name, value] of Object.entries(vars)) message = message.split(`{${name}}`).join(String(value))
  return message
}

/**
 * Pass the `t` function from useLanguage() to get translated relative time
 * ("2h ago" → "ከ2 ሰዓት በፊት"). Without it the English wording is returned.
 */
export function timeAgo(iso: string | null | undefined, t: TimeAgoTranslate = englishT): string {
  if (!iso) return "—"
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return "—"
  const seconds = Math.floor((Date.now() - then) / 1000)
  if (seconds < 0) return new Date(iso).toLocaleString()
  if (seconds < 60) return t("just now")
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return t("{n}m ago", { n: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t("{n}h ago", { n: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return t("{n}d ago", { n: days })
  return new Date(iso).toLocaleDateString()
}
