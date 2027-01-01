import { useCallback, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import PortalScreen, { ErrorState, FreshnessBadge, LoadingState } from "../components/PortalScreen"
import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { EmptyState } from "../components/ui/empty-state"
import { useCachedResource } from "../hooks/useCachedResource"
import { fetchAnnouncements } from "../services/announcements"
import {
  fetchNotifications,
  fetchMessages,
  markNotificationRead,
  markAllNotificationsRead,
  markMessageRead,
  type Notification,
  type Message,
} from "../services/notifications"
import { useI18n, type Language } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import type { SchoolTheme } from "../theme/colors"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface NotificationsScreenProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
  /** Open a deep-linked destination when the user taps a notification. */
  onOpenNotification?: (n: Notification) => void
  /** Initial tab (used when deep-linked to messages). */
  initialTab?: Tab
}

const NOTIFICATIONS_CACHE = "zenova.cache.notifications"
const MESSAGES_CACHE = "zenova.cache.messages"

type Tab = "notifications" | "messages"

/**
 * Inbox: Notifications and Messages tabs on the shared portal chrome. Unread
 * items carry the school's brand dot and a bold title; tapping marks read and
 * (for notifications) follows the deep link. No partner strip.
 */
export default function NotificationsScreen({
  schoolUrl,
  theme,
  onBack,
  onSessionExpired,
  onOpenNotification,
  initialTab = "notifications",
}: NotificationsScreenProps) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const [tab, setTab] = useState<Tab>(initialTab)

  const notifications = useCachedResource(
    useCallback(() => fetchNotifications(schoolUrl, false), [schoolUrl]),
    NOTIFICATIONS_CACHE,
  )
  const messages = useCachedResource(
    useCallback(() => fetchMessages(schoolUrl, false), [schoolUrl]),
    MESSAGES_CACHE,
  )
  const announcements = useCachedResource(
    useCallback(() => fetchAnnouncements(schoolUrl), [schoolUrl]),
    "zenova.cache.announcements",
  )

  if (notifications.sessionExpired || messages.sessionExpired || announcements.sessionExpired) {
    onSessionExpired()
  }

  const handleMarkNotificationRead = useCallback(
    async (n: Notification) => {
      if (n.notification_type === "announcement") return
      if (!n.is_read) {
        try {
          await markNotificationRead(schoolUrl, n.id)
          notifications.reload()
        } catch {
          // Non-fatal; the item stays unread.
        }
      }
      if (onOpenNotification) onOpenNotification(n)
    },
    [schoolUrl, notifications, onOpenNotification],
  )

  const handleMarkAllRead = useCallback(async () => {
    try {
      await markAllNotificationsRead(schoolUrl)
      notifications.reload()
    } catch {
      // Non-fatal.
    }
  }, [schoolUrl, notifications])

  const handleMarkMessageRead = useCallback(
    async (m: Message) => {
      if (m.is_read) return
      try {
        await markMessageRead(schoolUrl, m.id)
        messages.reload()
      } catch {
        // Non-fatal.
      }
    },
    [schoolUrl, messages],
  )

  const notifItems = notifications.data?.items ?? []
  const messageItems = messages.data?.items ?? []

  // School announcements share the inbox: one place to read what the school
  // said and what the system flagged. They arrive already read, so the unread
  // dot and "mark all read" only ever touch real notifications.
  const announcementItems = (announcements.data ?? []).map((a) => ({
    id: `announcement-${a.id}`,
    user_id: "",
    title: a.title,
    message: a.content,
    notification_type: "announcement",
    reference_type: "announcement",
    reference_id: a.id,
    is_read: true,
    read_at: null,
    created_at: a.created_at ?? null,
  }))

  const inboxItems = [...notifItems, ...announcementItems].sort(
    (a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime(),
  )

  const tabButton = (value: Tab, label: string) => {
    const active = tab === value
    return (
      <TapPressable
        label={label}
        role="tab"
        selected={active}
        onPress={() => setTab(value)}
        style={({ pressed }) => [
          styles.tab,
          { backgroundColor: active ? ui.accent : "transparent" },
          pressed && !active ? { backgroundColor: ui.accentSurface } : undefined,
        ]}
      >
        <Text style={[styles.tabText, { color: active ? ui.accentText : ui.textMuted }]}>{label}</Text>
      </TapPressable>
    )
  }

  return (
    <PortalScreen theme={theme} title={t("featureMessages")} onBack={onBack}>
      <View style={[styles.tabs, { backgroundColor: ui.surface, borderColor: ui.border }]}>
        {tabButton("notifications", t("notifications"))}
        {tabButton("messages", t("messages"))}
      </View>

      {tab === "notifications" ? (
        <>
          <FreshnessBadge freshness={notifications.freshness} />
          {notifications.data && notifItems.length > 0 ? (
            <TapPressable
              label={t("markAllRead")}
              onPress={handleMarkAllRead}
              style={styles.markAll}
            >
              <Text style={[styles.markAllText, { color: ui.accent }]}>{t("markAllRead")}</Text>
            </TapPressable>
          ) : null}
          {notifications.loading && !notifications.data ? <LoadingState /> : null}
          {notifications.error && !notifications.data ? (
            <ErrorState message={notifications.error} onRetry={notifications.reload} />
          ) : null}
          {notifications.data && inboxItems.length === 0 ? <EmptyState title={t("noNotifications")} /> : null}
          {inboxItems.map((n) => (
            <TapPressable key={n.id} label={n.title} onPress={() => handleMarkNotificationRead(n)} style={styles.item}>
              <Card style={styles.card}>
                <View style={styles.row}>
                  <Text style={[styles.title, { color: ui.text }, !n.is_read && styles.unreadTitle]}>{n.title}</Text>
                  {!n.is_read ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
                </View>
                {n.message ? <Text style={[styles.content, { color: ui.textMuted }]}>{n.message}</Text> : null}
                <Text style={[styles.date, { color: ui.textSubtle }]}>
                  {formatStamp(n.created_at, language)}
                </Text>
              </Card>
            </TapPressable>
          ))}
        </>
      ) : (
        <>
          <FreshnessBadge freshness={messages.freshness} />
          {messages.loading && !messages.data ? <LoadingState /> : null}
          {messages.error && !messages.data ? (
            <ErrorState message={messages.error} onRetry={messages.reload} />
          ) : null}
          {messages.data && messageItems.length === 0 ? <EmptyState title={t("noMessages")} /> : null}
          {messageItems.map((m) => (
            <TapPressable key={m.id} label={m.subject} onPress={() => handleMarkMessageRead(m)} style={styles.item}>
              <Card style={styles.card}>
                <View style={styles.row}>
                  <Text style={[styles.title, { color: ui.text }, !m.is_read && styles.unreadTitle]}>{m.subject}</Text>
                  {!m.is_read ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
                </View>
                {m.message ? <Text style={[styles.content, { color: ui.textMuted }]}>{m.message}</Text> : null}
                <Text style={[styles.date, { color: ui.textSubtle }]}>
                  {m.sender_name ? `${m.sender_name} · ` : ""}
                  {formatStamp(m.created_at, language)}
                </Text>
              </Card>
            </TapPressable>
          ))}
        </>
      )}
    </PortalScreen>
  )
}

function formatStamp(value: string | null | undefined, lang: Language): string {
  if (!value) return ""
  const date = formatDisplayDate(value, lang)
  const time = value.length >= 16 ? value.slice(11, 16) : ""
  return time ? `${date} ${time}` : date
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    gap: space.xs,
    padding: space.hair,
    borderRadius: radiusTokens.pill,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: space.md,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radiusTokens.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
  tabText: { ...typeScale.label, fontWeight: "700" },
  markAll: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginBottom: space.xs },
  markAllText: { ...typeScale.label, fontWeight: "700", textDecorationLine: "underline" },
  item: { width: "100%" },
  card: { padding: space.lg, marginBottom: space.md, gap: space.xs },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  title: { ...typeScale.bodyStrong, flexShrink: 1 },
  unreadTitle: { fontWeight: "800" },
  content: { ...typeScale.body },
  date: { ...typeScale.caption, marginTop: space.hair },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
