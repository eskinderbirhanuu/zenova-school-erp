import { StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { colors } from "../theme/colors"
import type { PeriodItem } from "../services/periods"

interface TodayPeriodsCardProps {
  periods: PeriodItem[]
  title?: string
  /** Show the teacher of every period (teacher view) instead of the room. */
  showTeacher?: boolean
  emptyLabel?: string
}

/**
 * The 1st .. 7th period of the day.
 *
 * One component for every role so the parent, the student and the teacher
 * always read the same schedule in the same order, with the same
 * past / running / next / upcoming markers.
 */
export default function TodayPeriodsCard({
  periods,
  title,
  showTeacher = false,
  emptyLabel,
}: TodayPeriodsCardProps) {
  const { t } = useI18n()

  return (
    <View style={styles.card}>
      {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
      {periods.length === 0 ? (
        <Text style={styles.empty}>{emptyLabel ?? t("noSchedule")}</Text>
      ) : (
        periods.map((period, index) => (
          <View
            key={period.entry_id || `${period.period_number}-${index}`}
            style={[
              styles.row,
              period.status === "current" && styles.rowCurrent,
              period.status === "next" && styles.rowNext,
              period.status === "past" && styles.rowPast,
            ]}
          >
            <View style={[styles.badge, period.status === "current" && styles.badgeCurrent]}>
              <Text style={[styles.badgeText, period.status === "current" && styles.badgeTextCurrent]}>
                {period.period_number ?? index + 1}
              </Text>
            </View>

            <View style={styles.body}>
              <Text
                style={[styles.subject, period.status === "past" && styles.textMuted]}
                numberOfLines={1}
              >
                {period.subject || t("noSubject")}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {period.start_time ?? "--:--"} – {period.end_time ?? "--:--"}
                {period.room ? ` • ${period.room}` : ""}
                {showTeacher && period.teacher_name ? ` • ${period.teacher_name}` : ""}
                {period.section_name ? ` • ${period.section_name}` : ""}
              </Text>
            </View>

            {period.status === "current" ? (
              <Text style={styles.pillNow}>{t("now")}</Text>
            ) : period.status === "next" ? (
              <Text style={styles.pillNext}>{t("next")}</Text>
            ) : null}
          </View>
        ))
      )}
    </View>
  )
}

/** Highlighted banner with the period that is running / coming next. */
export function NextPeriodBanner({
  currentPeriod,
  currentSubject,
  nextPeriod,
  nextSubject,
  nextStartTime,
}: {
  currentPeriod: number | null
  currentSubject: string | null
  nextPeriod: number | null
  nextSubject: string | null
  nextStartTime: string | null
}) {
  const { t } = useI18n()
  if (!currentPeriod && !nextPeriod) return null

  return (
    <View style={styles.banner}>
      {currentPeriod ? (
        <View style={styles.bannerBlock}>
          <Text style={styles.bannerLabel}>{t("currentPeriod")}</Text>
          <Text style={styles.bannerValue}>
            {t("periodNumber")} {currentPeriod}
          </Text>
          <Text style={styles.bannerSub} numberOfLines={1}>
            {currentSubject ?? t("noSubject")}
          </Text>
        </View>
      ) : null}

      {nextPeriod ? (
        <View style={[styles.bannerBlock, currentPeriod ? styles.bannerDivider : null]}>
          <Text style={styles.bannerLabel}>{t("nextPeriod")}</Text>
          <Text style={styles.bannerValue}>
            {t("periodNumber")} {nextPeriod}
          </Text>
          <Text style={styles.bannerSub} numberOfLines={1}>
            {nextSubject ?? t("noSubject")}
            {nextStartTime ? ` • ${nextStartTime}` : ""}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textPrimary,
    marginBottom: 10,
  },
  empty: { fontSize: 13, color: colors.textSecondary },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
    paddingHorizontal: 4,
  },
  rowCurrent: { backgroundColor: "rgba(16,185,129,0.10)" },
  rowNext: { backgroundColor: "rgba(99,102,241,0.08)" },
  rowPast: { opacity: 0.55 },
  badge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  badgeCurrent: { backgroundColor: colors.success },
  badgeText: { fontSize: 13, fontWeight: "800", color: colors.textSecondary },
  badgeTextCurrent: { color: "#fff" },
  body: { flex: 1 },
  subject: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  textMuted: { color: colors.textSecondary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  pillNow: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.success,
    marginLeft: 6,
  },
  pillNext: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.primary,
    marginLeft: 6,
  },
  banner: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  bannerBlock: { flex: 1 },
  bannerDivider: {
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    paddingLeft: 12,
    marginLeft: 12,
  },
  bannerLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  bannerValue: { fontSize: 18, fontWeight: "800", color: colors.textPrimary, marginTop: 2 },
  bannerSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
})
