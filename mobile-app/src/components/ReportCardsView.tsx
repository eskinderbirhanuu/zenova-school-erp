import { useCallback, useEffect, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import { DetailRow, EmptyNote, ErrorState, FreshnessBadge, LoadingState, SectionCard } from "./PortalScreen"
import { TapPressable } from "./ui/pressable"
import { useCachedResource } from "../hooks/useCachedResource"
import { fetchReportCard, fetchReportCards, type ReportCardDetail } from "../services/student"
import { useI18n } from "../i18n"
import { formatDisplayDate } from "../lib/ethiopian-date"
import { space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

const CARDS_CACHE = "zenova.cache.report.cards"

/**
 * The report cards this account may read (a student's own, or a parent's
 * children). The list comes from `/report-cards`; opening one reads its
 * subject rows from `/report-cards/{id}`.
 */
export default function ReportCardsView({ baseUrl }: { baseUrl: string }) {
  const { t, language } = useI18n()
  const ui = useTheme()
  const cards = useCachedResource(
    useCallback(() => fetchReportCards(baseUrl), [baseUrl]),
    CARDS_CACHE,
  )
  const [activeId, setActiveId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ReportCardDetail | null>(null)
  const [detailError, setDetailError] = useState("")
  const [loadingDetail, setLoadingDetail] = useState(false)

  useEffect(() => {
    if (!activeId) return
    let cancelled = false
    setLoadingDetail(true)
    setDetailError("")
    fetchReportCard(baseUrl, activeId)
      .then((card) => {
        if (!cancelled) setDetail(card)
      })
      .catch(() => {
        if (!cancelled) setDetailError(t("loadFailed"))
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })
    return () => {
      cancelled = true
    }
  }, [baseUrl, activeId, t])

  if (cards.loading && !cards.data) return <LoadingState />
  if (cards.error && !cards.data) return <ErrorState message={cards.error} onRetry={cards.reload} />
  const items = cards.data ?? []

  return (
    <>
      <FreshnessBadge freshness={cards.freshness} />
      {items.length === 0 ? (
        <SectionCard>
          <EmptyNote>{t("noReportCards")}</EmptyNote>
        </SectionCard>
      ) : (
        <SectionCard title={t("reportCards")}>
          {items.map((card) => (
            <TapPressable
              key={card.id}
              label={t("reportCards")}
              selected={card.id === activeId}
              onPress={() => setActiveId(card.id)}
            >
              <View style={[styles.row, { borderBottomColor: ui.divider }]}>
                <Text style={[styles.label, { color: ui.text }]}>{t("reportCards")}</Text>
                {card.generated_at ? (
                  <Text style={[styles.meta, { color: ui.textMuted }]}>
                    {formatDisplayDate(card.generated_at, language)}
                  </Text>
                ) : null}
              </View>
            </TapPressable>
          ))}
        </SectionCard>
      )}

      {activeId && loadingDetail && !detail ? <LoadingState /> : null}
      {activeId && detailError && !detail ? (
        <ErrorState message={detailError} onRetry={() => setActiveId((id) => id)} />
      ) : null}

      {detail ? (
        <SectionCard title={detail.semester_name || t("reportCards")}>
          <Text style={[styles.name, { color: ui.text }]}>{detail.student_name}</Text>
          <Text style={[styles.meta, { color: ui.textMuted }]}>{detail.class_name}</Text>
          <DetailRow
            label={t("overall")}
            value={`${detail.overall_percentage}% · ${detail.overall_grade}`}
          />
          {detail.subject_grades.map((row) => (
            <DetailRow
              key={row.subject}
              label={row.subject}
              value={`${row.percentage}% · ${row.grade}`}
            />
          ))}
        </SectionCard>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { ...typeScale.label, flex: 1 },
  name: { ...typeScale.bodyStrong },
  meta: { ...typeScale.caption, marginTop: space.hair },
})
