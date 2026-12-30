import { useCallback, useEffect, useMemo, useState } from "react"
import { FlatList, StyleSheet, Text, View } from "react-native"
import { fetchStaffFleet, fetchStaffSchools, staffLogout } from "../services/staff"
import type { FleetFetchOutcome, FleetSchool, SchoolsFetchOutcome, StaffFleet } from "../services/staffModel"
import {
  classifyLastSeen,
  fleetWindowLine,
  formatCount,
  sortSchoolsForDrilldown,
  type FleetT,
} from "../services/staffModel"
import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { Badge } from "../components/ui/badge"
import { EmptyState } from "../components/ui/empty-state"
import { useI18n } from "../i18n"
import { control, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface StaffDashboardScreenProps {
  onSignedOut: () => void
  /** The CC rejected the stored token — back to the staff sign-in. */
  onSessionExpired: () => void
}

/**
 * ZENOVA staff dashboard: fleet metrics and the school drill-down list.
 * Brand band on top (wordmark, subtitle, sign out), metric cards on the canvas,
 * one 56-pt list row per school with an online/offline badge. No partner strip.
 */
export default function StaffDashboardScreen({ onSignedOut, onSessionExpired }: StaffDashboardScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  const [fleet, setFleet] = useState<StaffFleet | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [schools, setSchools] = useState<FleetSchool[] | null>(null)
  const [schoolsFailed, setSchoolsFailed] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  // Map the fleet keys through the app translator so the pure helpers stay
  // unaware of React or the i18n context.
  const tFleet: FleetT = useCallback((key) => t(key), [t])

  const load = useCallback(async () => {
    setLoading(true)
    const [fleetResult, schoolsResult]: [FleetFetchOutcome, SchoolsFetchOutcome] = await Promise.all([
      fetchStaffFleet(),
      fetchStaffSchools(),
    ])
    setLoading(false)
    setNowMs(Date.now())
    // Either endpoint returning 401/403 means the same dead token; treat them
    // identically so a stale session can never linger on either pane.
    const expired = fleetResult.kind === "expired" || schoolsResult.kind === "expired"
    if (expired) {
      // The token is dead; only sign-in can recover. Drop it and let the app
      // route back to the staff login.
      await staffLogout()
      onSessionExpired()
      return
    }
    if (fleetResult.kind === "ok") {
      setFleet(fleetResult.fleet)
      setFailed(false)
    } else {
      setFleet(null)
      setFailed(true)
    }
    if (schoolsResult.kind === "ok") {
      setSchools(schoolsResult.schools)
      setSchoolsFailed(false)
    } else {
      setSchools(null)
      setSchoolsFailed(true)
    }
  }, [onSessionExpired])

  useEffect(() => {
    void load()
  }, [load])

  const handleSignOut = useCallback(async () => {
    await staffLogout()
    onSignedOut()
  }, [onSignedOut])

  const summary = fleet ? fleetWindowLine(fleet, tFleet) : ""
  const sortedSchools = useMemo(() => (schools ? sortSchoolsForDrilldown(schools) : []), [schools])

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <View style={styles.frame}>
        <View style={[styles.band, { backgroundColor: ui.brandBand }]}>
          <View style={styles.bandRow}>
            <View style={styles.brandBlock}>
              <Text style={[styles.brand, { color: ui.brandBandText }]}>{t("appName")}</Text>
              <Text style={[styles.bandSubtitle, { color: ui.brandBandTextMuted }]}>{t("staffDashboard")}</Text>
            </View>
            <TapPressable
              label={t("signOut")}
              onPress={handleSignOut}
              style={[styles.signOut, { backgroundColor: ui.brandBandChip, borderColor: ui.brandBandChip }]}
            >
              <Text style={[styles.signOutText, { color: ui.brandBandText }]}>{t("signOut")}</Text>
            </TapPressable>
          </View>
          {summary ? <Text style={[styles.windowLine, { color: ui.brandBandTextMuted }]}>{summary}</Text> : null}
        </View>

        <FlatList
          data={sortedSchools}
          keyExtractor={(school) => String(school.id)}
          renderItem={({ item }) => <SchoolRow school={item} nowMs={nowMs} t={tFleet} />}
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          onScrollBeginDrag={load}
          scrollEventThrottle={400}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <>
              {loading && !fleet ? <Text style={[styles.loading, { color: ui.textMuted }]}>{t("loading")}</Text> : null}
              {failed && !loading ? (
                <Text role="alert" style={[styles.error, { color: ui.danger }]}>
                  {t("failedToLoad")}
                </Text>
              ) : null}

              {fleet ? (
                <View style={styles.metrics}>
                  <MetricCard label={formatCount(tFleet("fleetSchools"), fleet.totalCustomers)} value={String(fleet.totalCustomers)} />
                  <MetricCard label={formatCount(tFleet("fleetLicenses"), fleet.activeLicenses)} value={String(fleet.activeLicenses)} />
                  <MetricCard
                    label={formatCount(tFleet("fleetOnline"), fleet.onlineNow)}
                    value={String(fleet.onlineNow)}
                    hint={fleetWindowLine(fleet, tFleet)}
                  />
                </View>
              ) : null}

              {fleet ? (
                <Text accessibilityRole="header" style={[styles.drilldownHeading, { color: ui.text }]}>
                  {tFleet("fleetSchoolsHeading")}
                </Text>
              ) : null}
              {schoolsFailed && !loading ? (
                <Text role="alert" style={[styles.error, { color: ui.danger }]}>
                  {t("failedToLoad")}
                </Text>
              ) : null}
            </>
          }
          ListEmptyComponent={
            schools && schools.length === 0 ? (
              <EmptyState title={tFleet("fleetNoSchools")} />
            ) : null
          }
        />
      </View>
    </View>
  )
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const ui = useTheme()
  return (
    <Card style={styles.metricCard}>
      <Text style={[styles.metricValue, { color: ui.text }]}>{formatCountLabel(value)}</Text>
      <Text style={[styles.metricLabel, { color: ui.textMuted }]}>{stripCounts(label)}</Text>
      {hint ? <Text style={[styles.metricHint, { color: ui.textMuted }]}>{hint}</Text> : null}
    </Card>
  )
}

function SchoolRow({ school, nowMs, t }: { school: FleetSchool; nowMs: number; t: FleetT }) {
  const ui = useTheme()
  const seen = classifyLastSeen(school.lastSeenAt, nowMs)
  return (
    <View
      style={[styles.schoolRow, { backgroundColor: ui.surface, borderColor: ui.border }]}
      accessibilityLabel={`${school.name} — ${t(school.online ? "schoolOnline" : "schoolOffline")}`}
    >
      <View
        style={[styles.statusDot, { backgroundColor: school.online ? ui.success : ui.borderStrong }]}
        aria-hidden
      />
      <View style={styles.schoolMain}>
        <Text style={[styles.schoolName, { color: ui.text }]} numberOfLines={1}>
          {school.name}
        </Text>
        <Text style={[styles.schoolMeta, { color: ui.textMuted }]} numberOfLines={1}>
          {[t(school.online ? "schoolOnline" : "schoolOffline"), formatCount(t(seen.key), seen.count)].join(" · ")}
        </Text>
      </View>
      {school.version ? (
        <Badge label={`v${school.version}`} tone="neutral" />
      ) : null}
    </View>
  )
}

// Labels arrive as translated templates ("12 schools"); the cards show the
// number big and the words small, so split them back apart.
function formatCountLabel(value: string): string {
  return value.split(" ")[0] ?? value
}

function stripCounts(label: string): string {
  return label.replace(/^\d+\s*/, "")
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  frame: { flex: 1, width: "100%", maxWidth: control.maxContentWidth, alignSelf: "center" },
  flex: { flex: 1 },
  band: {
    paddingTop: space.xl,
    paddingBottom: space.lg,
    paddingHorizontal: space.xl,
  },
  bandRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  brandBlock: { flex: 1, gap: space.hair },
  brand: { ...typeScale.title, fontWeight: "800", letterSpacing: 0.5 },
  bandSubtitle: { ...typeScale.caption },
  windowLine: { ...typeScale.caption, marginTop: space.sm },
  signOut: {
    minHeight: control.targetComfortable,
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
  },
  signOutText: { ...typeScale.label },
  scrollContent: { padding: space.xl, paddingBottom: space.giant },
  loading: { ...typeScale.body },
  error: { ...typeScale.body, marginBottom: space.md },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  metricCard: { flexGrow: 1, flexBasis: "45%", padding: space.lg, gap: space.xs },
  metricValue: { ...typeScale.title, fontWeight: "800" },
  metricLabel: { ...typeScale.caption },
  metricHint: { ...typeScale.caption },
  drilldownHeading: { ...typeScale.heading, marginTop: space.xl, marginBottom: space.md },
  schoolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginBottom: space.sm,
    minHeight: control.listRow,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  schoolMain: { flex: 1, minWidth: 0 },
  schoolName: { ...typeScale.bodyStrong },
  schoolMeta: { ...typeScale.caption, marginTop: space.hair },
})
