import { useCallback } from "react"
import { StyleSheet, Text, View } from "react-native"
import PortalScreen, {
  ErrorState,
  FreshnessBadge,
  LoadingState,
  SectionCard,
  StatTile,
} from "../components/PortalScreen"
import { PeriodsCard } from "../components/PeriodsCard"
import { useCachedResource } from "../hooks/useCachedResource"
import { useI18n } from "../i18n"
import {
  fetchAtRiskStudents,
  fetchChatThreads,
  fetchDirectorOverview,
  fetchTimetableToday,
  fetchUpcomingEvents,
} from "../services/spine"
import type { SchoolTheme } from "../theme/colors"
import { space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface DirectorPortalProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
}

/**
 * The Director's phone dashboard: the school's live day, attendance today,
 * alerts, at-risk students, the calendar and teacher messages — all from the
 * same endpoints the web dashboard reads, cached offline-first.
 */
export default function DirectorPortal({ schoolUrl, theme, onBack, onSessionExpired }: DirectorPortalProps) {
  const { t } = useI18n()
  const ui = useTheme()

  const overview = useCachedResource(
    useCallback(() => fetchDirectorOverview(schoolUrl), [schoolUrl]),
    "zenova.cache.director.overview",
  )
  const periods = useCachedResource(
    useCallback(() => fetchTimetableToday(schoolUrl), [schoolUrl]),
    "zenova.cache.director.today",
  )
  const atRisk = useCachedResource(
    useCallback(() => fetchAtRiskStudents(schoolUrl), [schoolUrl]),
    "zenova.cache.director.atRisk",
  )
  const events = useCachedResource(
    useCallback(() => fetchUpcomingEvents(schoolUrl, 30), [schoolUrl]),
    "zenova.cache.director.events",
  )
  const threads = useCachedResource(
    useCallback(() => fetchChatThreads(schoolUrl), [schoolUrl]),
    "zenova.cache.director.threads",
  )

  if (overview.sessionExpired || atRisk.sessionExpired || events.sessionExpired) {
    onSessionExpired()
  }

  return (
    <PortalScreen theme={theme} title={t("directorDashboard")} onBack={onBack}>
      {overview.loading && !overview.data ? <LoadingState /> : null}
      {overview.error && !overview.data ? <ErrorState message={overview.error} onRetry={overview.reload} /> : null}
      {overview.data ? (
        <>
          <FreshnessBadge freshness={overview.freshness} />
          <SectionCard title={overview.data.hero.school_name}>
            <View style={styles.statRow}>
              <StatTile label={t("roleStudents")} value={String(overview.data.totals.students ?? 0)} />
              <StatTile label={t("roleTeachers")} value={String(overview.data.totals.teachers ?? 0)} />
              <StatTile label={t("attendanceToday")} value={`${overview.data.attendance_today_pct}%`} />
            </View>
            {overview.data.alerts.length === 0 ? (
              <Text style={[styles.note, { color: ui.textMuted }]}>{t("noAlertsToday")}</Text>
            ) : (
              overview.data.alerts.map((alert) => (
                <Text key={alert.kind} style={[styles.alert, { color: ui.warning }]}>
                  {alert.message}
                </Text>
              ))
            )}
          </SectionCard>
        </>
      ) : null}

      {periods.loading && !periods.data ? <LoadingState /> : null}
      {periods.data ? <PeriodsCard periods={periods.data.periods} /> : null}

      <SectionCard title={t("atRiskStudents")}>
        {atRisk.data?.items.length ? (
          atRisk.data.items.slice(0, 8).map((student) => (
            <View key={student.student_id} style={styles.row}>
              <Text style={[styles.name, { color: ui.text }]} numberOfLines={1}>
                {student.name}
              </Text>
              <Text style={[styles.meta, { color: ui.textMuted }]} numberOfLines={1}>
                {student.section} · {student.attendance_pct}% · {student.reasons.join(", ")}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.note, { color: ui.textMuted }]}>{t("noStudents")}</Text>
        )}
      </SectionCard>

      <SectionCard title={t("schoolCalendar")}>
        {events.data?.items.length ? (
          events.data.items.slice(0, 7).map((event) => (
            <View key={event.id} style={styles.row}>
              <Text style={[styles.name, { color: ui.text }]} numberOfLines={1}>
                {event.title}
              </Text>
              <Text style={[styles.meta, { color: ui.textMuted }]}>
                {event.event_date ? event.event_date.slice(0, 10) : ""}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.note, { color: ui.textMuted }]}>{t("noEvents")}</Text>
        )}
      </SectionCard>

      <SectionCard title={t("teacherMessages")}>
        {threads.data?.items.length ? (
          threads.data.items.slice(0, 5).map((thread) => (
            <View key={thread.id} style={styles.row}>
              <Text style={[styles.name, { color: ui.text }]} numberOfLines={1}>
                {thread.title}
              </Text>
              <Text style={[styles.meta, { color: ui.textMuted }]} numberOfLines={1}>
                {thread.last_message}
              </Text>
            </View>
          ))
        ) : (
          <Text style={[styles.note, { color: ui.textMuted }]}>{t("noMessages")}</Text>
        )}
      </SectionCard>
    </PortalScreen>
  )
}

const styles = StyleSheet.create({
  statRow: { flexDirection: "row", gap: space.sm, marginTop: space.sm },
  note: { ...typeScale.caption, paddingVertical: space.xs },
  alert: { ...typeScale.label, paddingVertical: space.hair },
  row: { paddingVertical: space.xs, gap: space.hair },
  name: { ...typeScale.bodySm, fontWeight: "700" },
  meta: { ...typeScale.caption },
})
