"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Bell, Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useMe } from "@/hooks/queries"
import { getApiUrl, getWsUrl } from "@/lib/runtime-config"
import { toast } from "@/hooks/use-toast"
import { resolveNotificationDestination } from "./notification-destination"
import { useLanguage } from "@/lib/i18n"

interface NotificationItem {
  id: string
  user_id?: string
  school_id?: string | null
  title: string
  message?: string | null
  notification_type?: string | null
  reference_type?: string | null
  reference_id?: string | null
  is_read: boolean
  created_at?: string | null
}

function csrfToken() {
  return document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/)?.[1] ?? ""
}

function notificationItems(payload: unknown): NotificationItem[] {
  if (Array.isArray(payload)) return payload as NotificationItem[]
  if (payload && typeof payload === "object" && "items" in payload && Array.isArray(payload.items)) {
    return payload.items as NotificationItem[]
  }
  throw new Error("The notification service returned an unexpected response.")
}

export function NotificationBell() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [activeNotificationId, setActiveNotificationId] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const { data: user } = useMe()
  const { t } = useLanguage()
  const router = useRouter()
  const API_BASE = getApiUrl()
  const WS_BASE = getWsUrl(API_BASE)
  const unreadCount = notifications.filter((notification) => !notification.is_read).length

  const load = useCallback(async () => {
    const opts: RequestInit = {
      credentials: "include",
      headers: { "X-CSRF-Token": csrfToken() },
    }
    try {
      const response = await fetch(`${API_BASE}/notifications?page=1&page_size=50`, opts)
      const payload = await response.json()
      if (!response.ok) {
        const detail = payload && typeof payload === "object" && "detail" in payload
          ? String(payload.detail)
          : t("Unable to load notifications.")
        throw new Error(detail)
      }
      setLoadError("")
      setNotifications(notificationItems(payload))
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t("Unable to load notifications."))
    } finally {
      setLoading(false)
    }
  }, [API_BASE])

  useEffect(() => {
    if (!user) return
    const initialLoadTimer = window.setTimeout(() => void load(), 0)
    const wsUrl = `${WS_BASE}/ws/notifications`
    let ws: WebSocket | null = null
    let disposed = false
    let retryTimer: number | undefined
    try {
      ws = new WebSocket(wsUrl)
      ws.onmessage = (e) => {
        try {
          const notification = JSON.parse(e.data) as NotificationItem
          if (!notification.id) return
          setNotifications((previous) => [
            notification,
            ...previous.filter((item) => item.id !== notification.id),
          ].slice(0, 50))
        } catch {
          setLoadError(t("A live notification could not be read. Refresh the list to try again."))
        }
      }
      ws.onclose = () => {
        if (!disposed) retryTimer = window.setTimeout(() => void load(), 30000)
      }
      wsRef.current = ws
    } catch {
      console.warn("Live notification updates are unavailable; the notification list will still load.")
    }
    return () => {
      disposed = true
      window.clearTimeout(initialLoadTimer)
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      if (ws) ws.onclose = null
      ws?.close()
      if (wsRef.current === ws) wsRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, load])

  const openNotification = async (notification: NotificationItem) => {
    setActiveNotificationId(notification.id)
    try {
      if (!notification.is_read) {
        const response = await fetch(`${API_BASE}/notifications/${encodeURIComponent(notification.id)}/read`, {
          method: "POST",
          credentials: "include",
          headers: { "X-CSRF-Token": csrfToken() },
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          const detail = payload && typeof payload === "object" && "detail" in payload
            ? String(payload.detail)
            : t("Unable to mark this notification as read.")
          throw new Error(detail)
        }
        setNotifications((previous) => previous.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item,
        ))
      }

      const destination = resolveNotificationDestination(notification, user?.role)
      if ("reason" in destination) {
        toast({ title: t("Notification can't be opened"), description: destination.reason, variant: "destructive" })
        return
      }
      router.push(destination.href)
    } catch (error) {
      toast({
        title: t("Notification action failed"),
        description: error instanceof Error ? error.message : t("Unable to open this notification."),
        variant: "destructive",
      })
    } finally {
      setActiveNotificationId(null)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t("Notifications")}>
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        {loading && notifications.length === 0 && (
          <DropdownMenuItem disabled className="text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("Loading notifications…")}
          </DropdownMenuItem>
        )}
        {loadError && (
          <DropdownMenuItem
            className="whitespace-normal text-destructive"
            onClick={() => {
              setLoading(true)
              setLoadError("")
              void load()
            }}
          >
            {loadError} {t("Retry")}
          </DropdownMenuItem>
        )}
        {!loading && !loadError && notifications.length === 0 && (
          <DropdownMenuItem disabled className="text-muted-foreground">{t("No notifications")}</DropdownMenuItem>
        )}
        {notifications.map((notification) => (
          <DropdownMenuItem
            key={notification.id}
            className={`flex flex-col items-start gap-1 py-2 ${notification.is_read ? "opacity-70" : ""}`}
            disabled={activeNotificationId === notification.id}
            onClick={() => void openNotification(notification)}
          >
            <span className="flex w-full items-center gap-2 font-medium text-sm">
              {!notification.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label={t("Unread")} />}
              {notification.title}
              {activeNotificationId === notification.id && <Loader2 className="ml-auto h-3 w-3 animate-spin" />}
              {notification.is_read && <Check className="ml-auto h-3 w-3 text-muted-foreground" aria-label={t("Read")} />}
            </span>
            {notification.message && <span className="text-xs text-muted-foreground line-clamp-2">{notification.message}</span>}
            {notification.created_at && (
              <span className="text-[10px] text-muted-foreground">
                {new Date(notification.created_at).toLocaleDateString()}
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
