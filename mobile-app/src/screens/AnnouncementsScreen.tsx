import { useCallback } from "react"
import { StyleSheet, Text } from "react-native"
import PortalScreen, { LoadingState, ErrorState, FreshnessBadge, SectionCard } from "../components/PortalScreen"
import { useCachedResource } from "../hooks/useCachedResource"
import { fetchAnnouncements, type Announcement } from "../services/announcements"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { space, type as typeScale } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

interface AnnouncementsScreenProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
}

const ANNOUNCEMENTS_CACHE = "zenova.cache.announcements"

export default function AnnouncementsScreen({ schoolUrl, theme, onBack, onSessionExpired }: AnnouncementsScreenProps) {
  const { t } = useI18n()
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
      {data && data.length === 0 ? (
        <SectionCard>
          <Text style={styles.empty}>{t("noAnnouncements")}</Text>
        </SectionCard>
      ) : null}
      {data?.map((a: Announcement) => (
        <SectionCard key={a.id}>
          <Text style={styles.title}>{a.title}</Text>
          <Text style={styles.content}>{a.content}</Text>
          {a.created_at ? <Text style={styles.date}>{a.created_at.slice(0, 10)}</Text> : null}
        </SectionCard>
      ))}
    </PortalScreen>
  )
}

const styles = createThemedStyles({
  title: { ...typeScale.label, fontWeight: "800", color: colors.textPrimary },
  content: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: space.xs, lineHeight: 19 },
  date: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: 8 },
  empty: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, paddingVertical: space.xs },
})
