"use client"

import Link from "next/link"
import { ShieldAlert } from "lucide-react"
import { useT } from "@/lib/i18n"
import { AppShell } from "@/app/components/AppShell"
import { Button } from "@/app/components/ui"

export default function NoAccessPage() {
  const t = useT()
  return (
    <AppShell>
      <div className="card mx-auto mt-10 max-w-md p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-600">
          <ShieldAlert className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-ink">{t("common.forbidden")}</h1>
        <p className="mt-1.5 text-sm text-muted">{t("ws.noAccessBody")}</p>
        <Link href="/" className="mt-5 inline-block">
          <Button>{t("common.back")}</Button>
        </Link>
      </div>
    </AppShell>
  )
}
