"use client"

import type { ComponentType } from "react"
import { useParams } from "next/navigation"
import { TeamWorkspace } from "@/app/components/teams/common"
import { FinanceTeam } from "@/app/components/teams/Finance"
import { SalesTeam } from "@/app/components/teams/Sales"
import { SupportTeam } from "@/app/components/teams/Support"
import { OperationsTeam } from "@/app/components/teams/Operations"
import { DeveloperTeam } from "@/app/components/teams/Developer"
import { PrintingTeam } from "@/app/components/teams/Printing"
import { ManagerTeam } from "@/app/components/teams/Manager"
import { DirectorTeam } from "@/app/components/teams/Director"
import { CustomerSuccessTeam, ImplementationTeam, MarketingTeam, SecurityTeam } from "@/app/components/teams/SimpleTeams"
import { HardwareTeam } from "@/app/components/teams/Hardware"

const DASHBOARDS: Record<string, ComponentType> = {
  finance: FinanceTeam,
  sales: SalesTeam,
  support: SupportTeam,
  operations: OperationsTeam,
  developer: DeveloperTeam,
  printing: PrintingTeam,
  manager: ManagerTeam,
  director: DirectorTeam,
  implementation: ImplementationTeam,
  "customer-success": CustomerSuccessTeam,
  security: SecurityTeam,
  marketing: MarketingTeam,
  hardware: HardwareTeam,
}

export default function TeamWorkspacePage() {
  const params = useParams<{ team: string }>()
  const key = decodeURIComponent(params.team || "").toLowerCase()
  const Dashboard = DASHBOARDS[key]
  if (!Dashboard) {
    return (
      <TeamWorkspace teamKey={key}>
        <div />
      </TeamWorkspace>
    )
  }
  return <Dashboard />
}
