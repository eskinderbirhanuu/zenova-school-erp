"use client"

import { useParams } from "next/navigation"
import { LoginScreen } from "@/app/components/LoginScreen"

/** Team-branded sign-in: sends `team` with the login and lands on the team workspace. */
export default function TeamLoginPage() {
  const params = useParams<{ team: string }>()
  const team = decodeURIComponent(params.team || "").toLowerCase()
  return <LoginScreen team={team} />
}
