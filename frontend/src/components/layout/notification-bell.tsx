"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Bell, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useMe } from "@/hooks/queries"
import { toast } from "@/hooks/use-toast"
import { getApiUrl, getWsUrl } from "@/lib/runtime-config"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    cantOpen: "Notification can't be opened",
    noPermission: "You don't have permission to view this student record.",
    notificationsAria: "Notifications",
    noNew: "No new notifications",
    read: "Read",
  },
  am: {
    cantOpen: "ማሳወቂያውን መክፈት አይቻልም",
    noPermission: "ይህን የተማሪ መዝገብ ለማየት ፈቃድ የለዎትም።",
    notificationsAria: "ማሳወቂያዎች",
    noNew: "አዲስ ማሳወቂያ የለም",
    read: "ተነቧል",
  },
  om: {
    cantOpen: "Beeksisni hin banamne",
    noPermission: "Galmee barataa kana ilaaluuf eeyyama hin qabdu.",
    notificationsAria: "Beeksisoota",
    noNew: "Beeksisni haaraan hin jiru",
    read: "Dubbifame",
  },
  ti: {
    cantOpen: "ማሳወቕቲ መኽፈት ኣይከኣልን",
    noPermission: "ነዚ መዝገብ ተምሃራይ ንምርኣይ ፍቓድ የብልካን።",
    notificationsAria: "ማሳወቕትታት",
    noNew: "ሓዱሽ ማሳወቕቲ የለን",
    read: "ተነቢቡ",
  },
}

// Roles that may open a student record from a notification. Everyone else (a
// parent, for example) is told plainly instead of being bounced by the router.
const STUDENT_RECORD_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "DIRECTOR",
  "REGISTRAR",
  "TEACHER",
  "AUDITOR",
  "ZENOVA_SUPPORT",
]

const csrfHeaders = () => ({
  "X-CSRF-Token": document.cookie.replace(/(?:(?:^|.*;\s*)csrf_token\s*=\s*([^;]*).*$)|^.*$/, "$1"),
})

export function NotificationBell() {
  const router = useRouter()
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [notifications, setNotifications] = useState<any[]>([])
  const wsRef = useRef<WebSocket | null>(null)
  const { data: user } = useMe()
  const API_BASE = getApiUrl()
  const WS_BASE = getWsUrl(API_BASE)
  const unread = notifications.filter((n) => !n.is_read).length

  const load = useCallback(() => {
    const opts: RequestInit = { credentials: "include", headers: csrfHeaders() }
    const notificationsRequest = fetch(`${API_BASE}/notifications?page=1&page_size=50`, opts)
      .then((r) => r.json())
      .then((data: unknown) => {
        // The API returns a paginated envelope: { items, total, page, ... }.
        const items = Array.isArray(data) ? data : (data as { items?: unknown })?.items
        return Array.isArray(items) ? (items as any[]) : []
      })
      .catch(() => [] as any[])

    // School announcements belong in the same feed: one place to read what
    // the school said and what the system flagged. They arrive already read,
    // so they never inflate the unread badge.
    const announcementsRequest = fetch(`${API_BASE}/announcements?page=1&page_size=20`, opts)
      .then((r) => r.json())
      .then((data: unknown) => {
        const items = Array.isArray(data) ? data : []
        return items.map((row: any) => ({
          id: `announcement-${row.id}`,
          title: row.title,
          message: row.content,
          is_read: true,
          reference_type: "announcement",
          reference_id: row.id,
          created_at: row.created_at,
        }))
      })
      .catch(() => [] as any[])

    Promise.all([notificationsRequest, announcementsRequest]).then(([notifications, announcements]) => {
      const merged = [...notifications, ...announcements].sort(
        (a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
      )
      setNotifications(merged.slice(0, 50))
    })
  }, [API_BASE])

  useEffect(() => {
    if (!user) return
    load()
    const wsUrl = `${WS_BASE}/ws/notifications`
    let ws: WebSocket | null = null
    try {
      ws = new WebSocket(wsUrl)
      ws.onmessage = (e) => {
        try {
          const n = JSON.parse(e.data)
          setNotifications(prev => [n, ...prev].slice(0, 50))
        } catch {}
      }
      ws.onclose = () => { setTimeout(load, 30000) }
      wsRef.current = ws
    } catch { load() }
    return () => { ws?.close() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, load])

  const markRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)))
    await fetch(`${API_BASE}/notifications/${id}/read`, {
      method: "POST",
      credentials: "include",
      headers: csrfHeaders(),
    })
  }

  const openNotification = async (n: any) => {
    if (!n.is_read) await markRead(n.id)
    if (n.reference_type === "student" && n.reference_id) {
      const role = String((user as { role?: string } | undefined)?.role || "").toUpperCase()
      if (!STUDENT_RECORD_ROLES.includes(role)) {
        toast({
          title: t.cantOpen,
          description: t.noPermission,
        })
        return
      }
      router.push(`/registrar/students/${n.reference_id}`)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t.notificationsAria}>
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        {notifications.length === 0 && <DropdownMenuItem className="text-muted-foreground">{t.noNew}</DropdownMenuItem>}
        {notifications.map((n: any) => (
          <DropdownMenuItem key={n.id} className="flex flex-col items-start gap-1 py-2" onClick={() => openNotification(n)}>
            <span className="flex w-full items-center justify-between gap-2">
              <span className="font-medium text-sm">{n.title}</span>
              {n.is_read && (
                <span aria-label={t.read} title={t.read}>
                  <Check className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                </span>
              )}
            </span>
            {n.message && <span className="text-xs text-muted-foreground line-clamp-2">{n.message}</span>}
            <span className="text-[10px] text-muted-foreground">{new Date(n.created_at).toLocaleDateString()}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
