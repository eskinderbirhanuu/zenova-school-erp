"use client"

import { useEffect, useState } from "react"
import { getApiUrl } from "@/lib/runtime-config"

export interface SchoolBranding {
  name: string
  logo_url: string | null
  website?: string | null
  description?: string | null
  telegram_url?: string | null
  instagram_url?: string | null
  facebook_url?: string | null
  tiktok_url?: string | null
  youtube_url?: string | null
  is_setup_complete?: boolean
}

let cached: SchoolBranding | null = null
let inflight: Promise<SchoolBranding | null> | null = null

/** Fetch (and cache) the active school's branding from the public endpoint. */
export async function fetchSchoolBranding(force = false): Promise<SchoolBranding | null> {
  if (cached && !force) return cached
  if (!inflight || force) {
    inflight = fetch(`${getApiUrl()}/setup/school-branding`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SchoolBranding | null) => {
        if (data && data.name && data.is_setup_complete) {
          cached = data
          return data
        }
        return null
      })
      .catch(() => null)
      .finally(() => { inflight = null })
  }
  return inflight
}

/** Returns the school branding once the school has been activated (null before that). */
export function useSchoolBranding(): SchoolBranding | null {
  const [branding, setBranding] = useState<SchoolBranding | null>(cached)
  useEffect(() => {
    let alive = true
    fetchSchoolBranding().then((b) => { if (alive) setBranding(b) })
    return () => { alive = false }
  }, [])
  return branding
}
