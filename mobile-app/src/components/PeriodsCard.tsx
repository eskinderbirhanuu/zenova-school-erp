import { StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"
import type { PeriodRow } from "../services/spine"
import { SectionCard } from "./PortalScreen"

/**
 * Today's periods 1–7, the shared school-day spine on the phone. The running
 * period is marked with the accent, the next one with a quiet chip, and past
 * periods fade — the same reading as the web dashboard.
 */
export function PeriodsCard({ periods }: { periods: PeriodRow[] }) {
  const { t } = useI18n()
  const ui = useTheme()

  const statusLabel = (status: PeriodRow["status"]) => {
    if (status === "current") return t("periodNow")
    if (status === "next") return t("periodNext")
    if (status === "past") return t("periodPast")
    return t("periodUpcoming")
  }

  return (
    <SectionCard title={t("todayPeriods")}>
      {periods.length === 0 ? (
        <Text style={[styles.empty, { color: ui.textMuted }]}>{t("noPeriodsToday")}</Text>
      ) : (
        periods.map((period) => {
          const active = period.status === "current"
          const next = period.status === "next"
          return (
            <View
              key={period.entry_id}
              style={[
                styles.row,
                {
                  backgroundColor: active ? ui.accentSurface : ui.sunken,
                  borderColor: active ? ui.accent : next ? ui.borderStrong : "transparent",
                },
              ]}
            >
              <View style={[styles.number, { backgroundColor: active ? ui.accent : ui.surface }]}>
                <Text style={[styles.numberText, { color: active ? ui.accentText : ui.text }]}>
                  {period.period_number}
                </Text>
              </View>
              <View style={styles.body}>
                <Text style={[styles.subject, { color: ui.text }]} numberOfLines={1}>
                  {period.subject || "—"}
                </Text>
                <Text style={[styles.meta, { color: ui.textMuted }]} numberOfLines={1}>
                  {period.start_time}–{period.end_time}
                  {period.room ? ` · ${period.room}` : ""}
                  {period.teacher_name ? ` · ${period.teacher_name}` : ""}
                </Text>
              </View>
              <Text style={[styles.status, { color: active ? ui.accent : ui.textMuted }]}>
                {statusLabel(period.status)}
              </Text>
            </View>
          )
        })
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  empty: { ...typeScale.bodySm, paddingVertical: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radiusTokens.md,
    borderWidth: 1,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    marginBottom: space.xs,
  },
  number: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  numberText: { ...typeScale.label, fontWeight: "800" },
  body: { flex: 1, gap: space.hair },
  subject: { ...typeScale.bodySm, fontWeight: "700" },
  meta: { ...typeScale.caption },
  status: { ...typeScale.caption, fontWeight: "700" },
})
