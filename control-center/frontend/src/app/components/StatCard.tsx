"use client"

import { ReactNode } from "react"

interface StatCardProps {
  label: string
  value: number | string
  icon: React.ReactNode
  color: string
  bg: string
  delta?: string
  loading?: boolean
  trend?: "up" | "down" | "neutral"
}

export function StatCard({ label, value, icon, color, bg, delta, loading = false, trend }: StatCardProps) {
  return (
    <div className="stat-card animate-slide-in">
      <div className="flex items-center justify-between">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${bg}`}>
          <span className={`${color} h-5 w-5`}>{icon}</span>
        </div>
        {delta && <span className="text-caption text-slate-400 dark:text-slate-400">{delta}</span>}
      </div>
      <p className="mt-4 text-3xl font-bold text-slate-900 dark:text-white">
        {loading ? (
          <span className="skeleton h-8 w-24" aria-hidden="true" />
        ) : (
          value
        )}
      </p>
      <p className="mt-1 text-caption text-slate-500 dark:text-slate-400">{label}</p>
      {delta && (
        <p className="mt-1 text-caption text-slate-500 dark:text-slate-400">{delta}</p>
      )}
    </div>
  )
}