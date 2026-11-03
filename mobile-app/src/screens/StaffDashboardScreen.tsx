import { useCallback, useEffect, useMemo, useState } from "react"
import { FlatList, Text, View } from "react-native"
import { fetchStaffFleet, fetchStaffSchools, staffLogout } from "../services/staff"
import type { FleetFetchOutcome, FleetSchool, SchoolsFetchOutcome, StaffFleet } from "../services/staffModel"
import {
  classifyLastSeen,
  fleetSummaryLine,
  fleetWindowLine,
  formatCount,
  sortSchoolsForDrilldown,
  type FleetT,
} from "../services/staffModel"
import { TapPressable } from "../components/ui/pressable"
import { useI18n } from "../i18n"
import { colors } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

interface StaffDashboardScreenProps {
  onSignedOut: () => void
  /** The CC rejected the stored token — back to the staff sign-in. */
  onSessionExpired: () => void
}

export default function StaffDashboardScreen({ onSignedOut, onSessionExpired }: StaffDashboardScreenProps) {
  const { t } = useI18n()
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
    <View style={styles.container}>
      <View style={styles.band}>
        <View style={styles.bandRow}>
          <View style={styles.brandBlock}>
            <Text style={styles.brand}>{t("appName")}</Text>
            <Text style={styles.bandSubtitle}>{t("staffDashboard")}</Text>
          </View>
          <TapPressable label={t("signOut")} onPress={handleSignOut} style={styles.signOut}>
            <Text style={styles.signOutText}>{t("signOut")}</Text>
          </TapPressable>
        </View>
        {summary ? <Text style={styles.windowLine}>{summary}</Text> : null}
      </View>

      <FlatList
        data={sortedSchools}
        keyExtractor={(school) => String(school.id)}
        renderItem={({ item }) => <SchoolRow school={item} nowMs={nowMs} t={tFleet} />}
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        onScrollBeginDrag={load}
        scrollEventThrottle={400}
        ListHeaderComponent={
          <>
            {loading && !fleet ? <Text style={styles.loading}>{t("loading")}</Text> : null}
            {failed && !loading ? (
              <Text role="alert" style={styles.error}>
                {t("failedToLoad")}
              </Text>
            ) : null}

            {fleet ? (
              <View style={styles.metrics}>
                <MetricCard label={tFleet("fleetSchools")} value={String(fleet.totalCustomers)} />
                <MetricCard label={tFleet("fleetLicenses")} value={String(fleet.activeLicenses)} />
                <MetricCard
                  label={tFleet("fleetOnline")}
                  value={String(fleet.onlineNow)}
                  hint={fleetWindowLine(fleet, tFleet)}
                />
              </View>
            ) : null}

            {fleet ? <Text style={styles.drilldownHeading}>{tFleet("fleetSchoolsHeading")}</Text> : null}
            {schoolsFailed && !loading ? (
              <Text role="alert" style={styles.error}>
                {t("failedToLoad")}
              </Text>
            ) : null}
            {schools && schools.length === 0 ? (
              <Text style={styles.drilldownEmpty}>{tFleet("fleetNoSchools")}</Text>
            ) : null}
          </>
        }
      />
    </View>
  )
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricValue}>{formatCountLabel(value)}</Text>
      <Text style={styles.metricLabel}>{stripCounts(label)}</Text>
      {hint ? <Text style={styles.metricHint}>{hint}</Text> : null}
    </View>
  )
}

function SchoolRow({ school, nowMs, t }: { school: FleetSchool; nowMs: number; t: FleetT }) {
  const seen = classifyLastSeen(school.lastSeenAt, nowMs)
  return (
    <View style={styles.schoolRow} accessibilityLabel={`${school.name} — ${t(school.online ? "schoolOnline" : "schoolOffline")}`}>
      <View
        style={[styles.statusDot, school.online ? styles.statusDotOnline : styles.statusDotOffline]}
        aria-hidden
      />
      <View style={styles.schoolMain}>
        <Text style={styles.schoolName} numberOfLines={1}>
          {school.name}
        </Text>
        <Text style={styles.schoolMeta} numberOfLines={1}>
          {[
            t(school.online ? "schoolOnline" : "schoolOffline"),
            formatCount(t(seen.key), seen.count),
          ].join(" · ")}
        </Text>
      </View>
      {school.version ? (
        <Text style={styles.schoolVersion} numberOfLines={1}>
          v{school.version}
        </Text>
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

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  band: {
    backgroundColor: colors.secondary,
    paddingTop: space.xl,
    paddingBottom: space.lg,
    paddingHorizontal: space.xl,
  },
  bandRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brandBlock: { flex: 1, marginRight: space.md },
  brand: { ...typeScale.title, fontWeight: "800", color: colors.textOnDark, letterSpacing: 0.5 },
  bandSubtitle: { ...typeScale.caption, color: colors.onBandSoft, marginTop: space.xs },
  signOut: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.onBandSoft,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
  },
  signOutText: { ...typeScale.caption, fontWeight: "600", color: colors.textOnDark },
  summary: { ...typeScale.caption, color: colors.onBandSoft, marginTop: space.md },
  windowLine: { ...typeScale.caption, color: colors.onBandSoft, marginTop: space.xs },
  scrollContent: { padding: space.xl, paddingBottom: space.giant },
  loading: { ...typeScale.body, color: colors.textSecondary },
  error: { ...typeScale.body, color: colors.error, marginBottom: space.md },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  metricCard: {
    flexGrow: 1,
    flexBasis: "45%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    ...elevation.card,
  },
  metricValue: { ...typeScale.title, fontWeight: "800", color: colors.textPrimary },
  metricLabel: { ...typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
  metricHint: { ...typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
  drilldownHeading: {
    ...typeScale.heading,
    fontWeight: "700",
    color: colors.textPrimary,
    marginTop: space.xl,
    marginBottom: space.md,
  },
  drilldownEmpty: { ...typeScale.body, color: colors.textSecondary },
  schoolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    marginBottom: space.sm,
    ...elevation.card,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusDotOnline: { backgroundColor: colors.success },
  statusDotOffline: { backgroundColor: colors.border },
  schoolMain: { flex: 1, minWidth: 0 },
  schoolName: { ...typeScale.body, fontWeight: "600", color: colors.textPrimary },
  schoolMeta: { ...typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  schoolVersion: {
    ...typeScale.caption,
    fontWeight: "600",
    color: colors.textSecondary,
    marginLeft: space.sm,
  },
})
