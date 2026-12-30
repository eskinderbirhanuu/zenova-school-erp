/**
 * One partner entry. The Control Center wire feed may also carry `active`,
 * `start_at`, `end_at` and `sort_order`; the client validates and filters them
 * (see `services/partners.ts`) and only keeps display fields afterwards.
 */
export interface Partner {
  name: string
  logo?: string | null
  tagline?: string | null
  description?: string | null
  url?: string | null
  active?: boolean
  start_at?: string | null
  end_at?: string | null
  sort_order?: number
}

/**
 * Bundled fallback partner list. The app tries to fetch the live feed from the
 * ZENOVA Control Center (`GET /api/v1/public/partners`) and falls back to this
 * list when the Control Center is unreachable or not configured.
 */
export const FALLBACK_PARTNERS: Partner[] = [
  { name: "ethio telecom", tagline: "Connectivity Partner" },
  { name: "Commercial Bank of Ethiopia", tagline: "Banking Partner" },
  { name: "Awash Bank", tagline: "Banking Partner" },
  { name: "Telebirr", tagline: "Mobile Money" },
  { name: "Chapa", tagline: "Payment Gateway" },
]
