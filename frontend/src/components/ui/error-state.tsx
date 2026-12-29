"use client"

import { AlertCircle, RefreshCw, ShieldAlert, WifiOff } from "lucide-react"
import { Button } from "./button"
import { cn } from "@/lib/utils"
import { pick, useLang } from "@/lib/i18n"

type ErrorKind = "generic" | "network" | "permission"

const KIND_PRESETS: Record<ErrorKind, { icon: typeof AlertCircle }> = {
  generic: { icon: AlertCircle },
  network: { icon: WifiOff },
  permission: { icon: ShieldAlert },
}

const COPY = {
  en: {
    genericTitle: "Something went wrong",
    genericDescription: "We couldn't load this data. Try again, and if it keeps failing contact your administrator.",
    networkTitle: "Connection problem",
    networkDescription: "The server didn't respond. Check your network connection and try again.",
    permissionTitle: "You don't have access",
    permissionDescription: "Your role doesn't include permission for this section. Ask an administrator to grant access.",
    reference: "Reference: {reference}",
    retry: "Try again",
  },
  am: {
    genericTitle: "የተሳሳተ ነገር ተከስቷል",
    genericDescription: "ይህን መረጃ መጫን አልተቻለንም። እንደገና ይሞክሩ፤ ችግሩ ከቀጠለ አስተዳዳሪዎን ያገናኙ።",
    networkTitle: "የግንኙነት ችግር",
    networkDescription: "አገልጋዩ ምላሽ አልሰጠም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    permissionTitle: "መዳረሻ የለዎትም",
    permissionDescription: "የእርስዎ ሚና ለዚህ ክፍል ፈቃድ አያካትትም። አስተዳዳሪው መዳረሻ እንዲሰጥ ይጠይቁ።",
    reference: "ማጣቀሻ፦ {reference}",
    retry: "እንደገና ይሞክሩ",
  },
  om: {
    genericTitle: "Wanti tokko dogoggora ta'e",
    genericDescription: "Daataa kana fechuu hin dandeenye. Irra deebi'ii yaalaa, yoo itti fufe adeemsaa keessan quunnamaa.",
    networkTitle: "Rakkoo quunnamtii",
    networkDescription: "Kaadimni deebii hin kennine. Quunnamtii neetwoorkii keessan ilaalaa irra deebi'aa yaalaa.",
    permissionTitle: "Eeyyama hin qabdan",
    permissionDescription: "Gaheen keessan kutaa kanaaf eeyyama hin qabu. Adeemsaan akka eeyyama kennu gaafadhaa.",
    reference: "Wabii: {reference}",
    retry: "Irra deebi'ii yaali",
  },
  ti: {
    genericTitle: "ገለ ጸገም ተፈጥሩ",
    genericDescription: "እዚ ዳታ ክንጸዕን ኣይከኣለንን። እንደገና ፍተን፣ ጸገሙ ዝቕጽል እንተኾይኑ ኣማሓዳሪኻ ተወከስ።",
    networkTitle: "ጸገም ምትእስሳር",
    networkDescription: "ኣገልጋሊ መልሲ ኣይሃበን። ምትእስሳር ኔትወርክኻ ኣረጋግጽ እሞ እንደገና ፍተን።",
    permissionTitle: "ኣእተዋ የብልካን",
    permissionDescription: "ሚናኻ ንዚ ክፍሊ ፍቓድ ኣይሓዘን። ኣማሓዳሪ ኣእተዋ ክህበካ ሕተቶ።",
    reference: "መወከሲ: {reference}",
    retry: "እንደገና ፍተን",
  },
}

interface ErrorStateProps {
  /** Message from the API. Rendered as-is, so keep server messages user-safe. */
  message?: string
  kind?: ErrorKind
  title?: string
  onRetry?: () => void
  className?: string
  /** Optional error id for support (never a stack trace). */
  reference?: string
}

/**
 * ErrorState — one consistent failure presentation for every page.
 * Errors are announced to assistive tech (`role="alert"`) and always offer a
 * recovery action when one exists. Raw exception text is never displayed.
 */
export function ErrorState({
  message,
  kind = "generic",
  title,
  onRetry,
  className,
  reference,
}: ErrorStateProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const preset = KIND_PRESETS[kind]
  const Icon = preset.icon
  const presetTitle =
    kind === "network" ? t.networkTitle : kind === "permission" ? t.permissionTitle : t.genericTitle
  const presetDescription =
    kind === "network" ? t.networkDescription : kind === "permission" ? t.permissionDescription : t.genericDescription

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/25 bg-destructive-subtle px-6 py-10 text-center",
        className
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="space-y-1">
        <h3 className="text-body font-semibold text-foreground">{title || presetTitle}</h3>
        <p className="mx-auto max-w-md text-caption text-muted-foreground">
          {message || presetDescription}
        </p>
        {reference && (
          <p className="text-micro font-mono text-muted-foreground/80">
            {t.reference.replace("{reference}", reference)}
          </p>
        )}
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-1">
          <RefreshCw aria-hidden />
          {t.retry}
        </Button>
      )}
    </div>
  )
}

export default ErrorState
