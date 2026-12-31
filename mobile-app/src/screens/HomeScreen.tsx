import { useEffect, useState } from "react"
import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { Badge } from "../components/ui/badge"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { Icon } from "../components/ui/icon"
import { AnnouncementBar } from "../components/AnnouncementBar"
import { PartnerStrip } from "../components/PartnerTicker"
import { APP_VERSION } from "../config/app"
import type { Partner } from "../config/partners"
import { canShowPartnerStrip, fetchPartnerFeedData } from "../services/partners"
import { isStaffRole, isSupportedRole, portalsForRole } from "../services/roleRouting"
import type { SchoolTheme } from "../theme/colors"
import { control, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface HomeScreenProps {
  schoolName: string
  roleName: string | null
  theme: SchoolTheme
  onSignOut: () => void
  onChangeSchool: () => void
  onOpenPortal: (
    portal: "parent" | "student" | "announcements" | "teacher" | "director" | "notifications" | "security",
    /** Deep entry: open the teacher portal straight into the card scanner. */
    scan?: boolean,
  ) => void
}

type FeatureRoute = {
  key: string
  portal: "parent" | "student" | "announcements" | "teacher" | "director" | "notifications" | "security" | null
  scan?: boolean
}

const ROLE_FEATURES: Record<string, FeatureRoute[]> = {
  PARENT: [
    { key: "featureChildren", portal: "parent" },
    { key: "featureAttendance", portal: "parent" },
    { key: "featureResults", portal: "parent" },
    { key: "featureFees", portal: "parent" },
    { key: "featureAnnouncements", portal: "announcements" },
    { key: "featureMessages", portal: "notifications" },
    { key: "featureSecurity", portal: "security" },
  ],
  STUDENT: [
    { key: "featureAttendance", portal: "student" },
    { key: "featureResults", portal: "student" },
    { key: "featureExams", portal: "student" },
    { key: "featureSchedule", portal: "student" },
    { key: "featureAnnouncements", portal: "announcements" },
    { key: "featureMessages", portal: "notifications" },
    { key: "featureSecurity", portal: "security" },
  ],
  TEACHER: [
    { key: "featureAttendance", portal: "teacher" },
    { key: "scanTitle", portal: "teacher", scan: true },
    { key: "featureResults", portal: "teacher" },
    { key: "featureExams", portal: "teacher" },
    { key: "featureSchedule", portal: "teacher" },
    { key: "featureAnnouncements", portal: "announcements" },
    { key: "featureMessages", portal: "notifications" },
    { key: "featureSecurity", portal: "security" },
  ],
  DIRECTOR: [
    { key: "featureDirectorDashboard", portal: "director" },
    { key: "featureSchedule", portal: "director" },
    { key: "featureResults", portal: "director" },
    { key: "featureAnnouncements", portal: "announcements" },
    { key: "featureMessages", portal: "notifications" },
    { key: "featureSecurity", portal: "security" },
  ],
}

/**
 * Roles the mobile app does not serve (admin, registrar, finance, …) get only
 * the shared portals. Nothing here grants access — the backend remains the
 * authorization authority; this just avoids showing an empty grid.
 */
const DEFAULT_FEATURES: FeatureRoute[] = [
  { key: "featureAnnouncements", portal: "announcements" },
  { key: "featureMessages", portal: "notifications" },
  { key: "featureSecurity", portal: "security" },
]

function roleLabel(roleName: string | null, t: (k: never) => string): string | null {
  if (!roleName) return null
  const map: Record<string, string> = {
    PARENT: "roleParent",
    STUDENT: "roleStudent",
    TEACHER: "roleTeacher",
    DIRECTOR: "roleDirector",
  }
  if (map[roleName]) return t(map[roleName] as never)
  if (roleName.toUpperCase().includes("ADMIN") || roleName.toUpperCase().includes("DIRECTOR")) {
    return t("roleAdmin" as never)
  }
  return roleName
}

/**
 * One destination. The primary destination is a wide accent-tinted card so the
 * screen has a single obvious entry point; the rest are a calm two-column grid
 * of surface cards. A tile that leads somewhere carries a chevron; an
 * unopenable tile carries its "coming soon" note instead of a dead affordance.
 */
function FeatureTile({
  title,
  hint,
  variant,
  onPress,
}: {
  title: string
  hint: string | null
  variant: "hero" | "grid" | "full"
  onPress: (() => void) | undefined
}) {
  const theme = useTheme()
  const hero = variant === "hero"
  return (
    <TapPressable
      label={title}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        hero
          ? [styles.hero, { backgroundColor: theme.accentSurface, borderColor: theme.accent }]
          : variant === "grid"
            ? [styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]
            : [styles.tileFull, { backgroundColor: theme.surface, borderColor: theme.border }],
        !onPress ? { opacity: CONTROL_MUTED } : undefined,
        pressed && onPress ? { opacity: CONTROL_PRESSED } : undefined,
      ]}
    >
      <View style={styles.tileRow}>
        <Text style={[hero ? styles.heroTitle : styles.tileTitle, { color: hero ? theme.accent : theme.text }]} numberOfLines={2}>
          {title}
        </Text>
        {onPress ? <Icon name="chevron" color={hero ? theme.accent : theme.textMuted} /> : null}
      </View>
      {hint ? (
        <Text style={[styles.tileHint, { color: hero ? theme.accent : theme.textMuted }]}>{hint}</Text>
      ) : null}
    </TapPressable>
  )
}

const CONTROL_MUTED = 0.6
const CONTROL_PRESSED = 0.82

export default function HomeScreen({
  schoolName,
  roleName,
  theme: _schoolTheme,
  onSignOut,
  onChangeSchool,
  onOpenPortal,
}: HomeScreenProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const [partners, setPartners] = useState<Partner[]>([])
  const [showToStudents, setShowToStudents] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchPartnerFeedData()
      .then((feed) => {
        if (cancelled) return
        setPartners(feed.partners)
        setShowToStudents(feed.showToStudents)
      })
      .catch(() => {
        // The strip stays hidden; the home screen never depends on it.
      })
    return () => {
      cancelled = true
    }
  }, [])

  const supported = isSupportedRole(roleName)
  // Defence in depth: even for a supported role, drop any tile whose portal the
  // role may not open (keeps this list and roleRouting in agreement).
  const allowed = portalsForRole(roleName)
  const features = (ROLE_FEATURES[roleName ?? ""] ?? DEFAULT_FEATURES).filter(
    (feature) => !feature.portal || allowed.includes(feature.portal),
  )
  const label = roleLabel(roleName, t as never)

  const open = (feature: FeatureRoute) =>
    feature.portal ? () => onOpenPortal(feature.portal!, feature.scan) : undefined

  const primary = features[0] ?? null
  const secondary = primary ? features.slice(1) : []

  // Parents, teachers and staff see the strip on Home; students only when the
  // Control Center flag `show_to_students` is on (default false).
  const stripVisible = canShowPartnerStrip({ screen: "home", roleName, showToStudents })

  const actionRow = (
    <View style={styles.actionRow}>
      <SecondaryButton label={t("changeSchool")} onPress={onChangeSchool} style={styles.actionButton} />
      <PrimaryButton label={t("signOut")} onPress={onSignOut} style={styles.actionButton} />
    </View>
  )

  const versionNote = <Text style={[styles.note, { color: theme.textMuted }]}>ZENOVA mobile v{APP_VERSION}</Text>

  if (!supported) {
    return (
      <View style={[styles.container, { backgroundColor: theme.canvas }]}>
        <View style={styles.frame}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={[styles.school, { color: theme.text }]} numberOfLines={2}>
                {schoolName}
              </Text>
              {label ? <Badge label={label} tone="info" /> : null}
            </View>

            <Card style={styles.unsupportedCard}>
              <Text style={[styles.unsupportedTitle, { color: theme.text }]}>{t("unsupportedRoleTitle")}</Text>
              <Text style={[styles.unsupportedBody, { color: theme.textMuted }]}>{t("unsupportedRoleBody")}</Text>
              {isStaffRole(roleName) ? (
                <Text style={[styles.unsupportedNote, { color: theme.textMuted }]}>{t("unsupportedRoleStaffNote")}</Text>
              ) : null}
            </Card>

            {/* School-wide announcements are safe for any signed-in account. */}
            <FeatureTile
              title={t("featureAnnouncements")}
              hint={null}
              variant="full"
              onPress={() => onOpenPortal("announcements")}
            />

            {actionRow}
            {versionNote}
          </ScrollView>
          <AnnouncementBar visible={stripVisible} />
          <PartnerStrip items={partners} visible={stripVisible} label={t("partnersLabel")} />
        </View>
      </View>
    )
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <View style={styles.frame}>
        <FlatList
          data={secondary}
          keyExtractor={(feature) => feature.key}
          numColumns={2}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={secondary.length > 0 ? styles.gridRow : undefined}
          ListHeaderComponent={
            <>
              <View style={styles.header}>
                <Text accessibilityRole="header" style={[styles.school, { color: theme.text }]} numberOfLines={1}>
                  {schoolName}
                </Text>
                {label ? <Badge label={label} tone="info" /> : null}
              </View>
              {primary ? (
                <>
                  <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textMuted }]}>
                    {t("homeStartHere")}
                  </Text>
                  <FeatureTile
                    title={t(primary.key as never)}
                    hint={primary.portal ? t("open") : t("featureComingSoon")}
                    variant="hero"
                    onPress={open(primary)}
                  />
                </>
              ) : null}
              {secondary.length > 0 ? (
                <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.textMuted }]}>
                  {t("homeMoreActions")}
                </Text>
              ) : null}
            </>
          }
          renderItem={({ item: feature }) => (
            <FeatureTile
              title={t(feature.key as never)}
              hint={feature.portal ? null : t("featureComingSoon")}
              variant="grid"
              onPress={open(feature)}
            />
          )}
          ListFooterComponent={
            <>
              {actionRow}
              {versionNote}
            </>
          }
        />
        <AnnouncementBar visible={stripVisible} />
        <PartnerStrip items={partners} visible={stripVisible} label={t("partnersLabel")} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  frame: { flex: 1, width: "100%", maxWidth: control.maxContentWidth, alignSelf: "center" },
  content: { padding: space.xl, paddingTop: space.xxl, paddingBottom: space.xxxl },
  header: { alignItems: "center", gap: space.sm, marginBottom: space.lg },
  school: { ...typeScale.title, fontWeight: "800", textAlign: "center" },
  sectionTitle: {
    ...typeScale.micro,
    textTransform: "uppercase",
    marginBottom: space.md,
    marginTop: space.lg,
  },
  gridRow: { justifyContent: "space-between" },
  hero: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    padding: space.lg,
    minHeight: 88,
    justifyContent: "center",
  },
  heroTitle: { flexShrink: 1, ...typeScale.heading, fontWeight: "800" },
  tile: {
    width: "48%",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
    minHeight: 88,
    marginBottom: space.md,
    justifyContent: "space-between",
  },
  tileFull: {
    width: "100%",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
    minHeight: 88,
    marginBottom: space.lg,
    justifyContent: "center",
  },
  tileRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  tileTitle: { flexShrink: 1, ...typeScale.body, fontWeight: "700" },
  tileHint: { ...typeScale.caption, marginTop: space.xs },
  actionRow: { flexDirection: "row", gap: space.md, marginTop: space.xl },
  actionButton: { flex: 1 },
  unsupportedCard: { gap: space.sm, marginBottom: space.lg },
  unsupportedTitle: { ...typeScale.heading, fontWeight: "800" },
  unsupportedBody: { ...typeScale.body },
  unsupportedNote: { ...typeScale.caption, fontWeight: "600" },
  note: { ...typeScale.caption, textAlign: "center", marginTop: space.xxl },
})
