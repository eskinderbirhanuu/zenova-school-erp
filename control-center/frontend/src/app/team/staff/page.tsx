import { redirect } from "next/navigation"

/** Legacy path from v1.2 — the page now lives at /team-accounts. */
export default function LegacyStaffRedirect() {
  redirect("/team-accounts")
}
