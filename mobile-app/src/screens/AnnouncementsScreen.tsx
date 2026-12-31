import { useCallback } from "react"
import { StyleSheet, Text } from "react-native"
import PortalScreen, { LoadingState, ErrorState, FreshnessBadge, SectionCard } from "../components/PortalScreen"
import { EmptyState } from "../components/ui/empty-state"
import { useCachedResource } from "../hooks/useCachedResource"
import { fetchAnnouncements, type Announcement } from "../services/announcements"
import { useI18n } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import type { SchoolTheme } from "../theme/colors"
import { space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface AnnouncementsScreenProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
}

const ANNOUNCEMENTS_CACHE = "zenova.cache.announcements"

/**
 * School-wide announcements: one card per announcement (title, body, date),
 * with the shared loading, error and empty states. No partner strip.
 */
export default function AnnouncementsScreen({ schoolUrl, theme, onBack, onSessionExpired }: AnnouncementsScreenProps) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const { data, freshness, loading, error, sessionExpired, reload } = useCachedResource(
    useCallback(() => fetchAnnouncements(schoolUrl), [schoolUrl]),
    ANNOUNCEMENTS_CACHE,
  )

  if (sessionExpired) {
    onSessionExpired()
  }

  return (
    <PortalScreen theme={theme} title={t("featureAnnouncements")} onBack={onBack}>
      <FreshnessBadge freshness={freshness} />
      {loading && !data ? <LoadingState /> : null}
      {error && !data ? <ErrorState message={error} onRetry={reload} /> : null}
      {data && data.length === 0 ? <EmptyState title={t("noAnnouncements")} /> : null}
      {data?.map((a: Announcement) => (
        <SectionCard key={a.id}>
          <Text accessibilityRole="header" style={[styles.title, { color: ui.text }]}>
            {a.title}
          </Text>
          <Text style={[styles.content, { color: ui.textMuted }]}>{a.content}</Text>
          {a.created_at ? <Text style={[styles.date, { color: ui.textSubtle }]}>{formatDisplayDate(a.created_at, language)}</Text> : null}
        </SectionCard>
      ))}
    </PortalScreen>
  )
}

const styles = StyleSheet.create({
  title: { ...typeScale.bodyStrong, fontWeight: "700" },
  content: { ...typeScale.body, marginTop: space.hair },
  date: { ...typeScale.caption, marginTop: space.sm },
})
