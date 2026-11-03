"use client"

import { useQuery } from "@tanstack/react-query"
import api from "@/services/api"

/** Feature flags served by `GET /api/v1/config/features` (ZEN-021).
 *
 * Every optional module has a flag. A disabled module keeps its code in the
 * app but shows "Coming Soon" nav entries and the backend rejects its calls;
 * a missing key (older backend) defaults to enabled so a flag rollout can
 * never silently shutoff a module that currently works.
 */
export interface Features {
  chapa: boolean
  push?: boolean
  telebirr?: boolean
  nfc?: boolean
  qr?: boolean
  library?: boolean
  cafeteria?: boolean
  ai?: boolean
  sms?: boolean
}

export type FeatureKey = keyof Features

const DEFAULT_FEATURES: Features = {
  chapa: false,
  push: false,
  telebirr: true,
  nfc: true,
  qr: true,
  library: true,
  cafeteria: true,
  ai: true,
  sms: true,
}

export function useFeatures(): {
  features: Features
  loading: boolean
  isChapaEnabled: boolean
  isPushEnabled: boolean
  isFeatureEnabled: (key: FeatureKey) => boolean
} {
  const { data, isLoading } = useQuery<Features>({
    queryKey: ["features"],
    queryFn: () => api.get("/config/features").then((res) => res.data),
    staleTime: 300_000,
    retry: 1,
  })
  // Per-key override merge: a backend that answers with the new keys wins;
  // keys absent from the response fall back to defaults (not blanket false).
  const merged: Features = { ...DEFAULT_FEATURES }
  if (data) {
    for (const key of Object.keys(DEFAULT_FEATURES) as FeatureKey[]) {
      if (typeof data[key] === "boolean" && key in DEFAULT_FEATURES) {
        merged[key] = Boolean(data[key])
      }
    }
    // A present-but-falsy `chapa` must stay false even though the merged
    // default above is already false — explicit, not accidental.
    merged.chapa = data.chapa === true
    merged.push = data.push === true
  }
  const isFeatureEnabled = (key: FeatureKey) => merged[key] === true
  return {
    features: merged,
    loading: isLoading,
    isChapaEnabled: merged.chapa,
    isPushEnabled: merged.push ?? false,
    isFeatureEnabled,
  }
}
