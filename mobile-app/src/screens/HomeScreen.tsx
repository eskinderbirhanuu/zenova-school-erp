import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { TapPressable } from "../components/ui/pressable"
import { colors, type SchoolTheme } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { APP_VERSION } from "../config/app"
import { isStaffRole, isSupportedRole, portalsForRole } from "../services/roleRouting"
import { createThemedStyles } from "../theme/theme"

interface HomeScreenProps {
  schoolName: string
  roleName: string | null
  theme: SchoolTheme
  onSignOut: () => void
  onChangeSchool: () => void
  onOpenPortal: (
    portal: "parent" | "student" | "announcements" | "teacher" | "notifications" | "security",
    /** Deep entry: open the teacher portal straight into the card scanner. */
    scan?: boolean,
  ) => void
}

type FeatureRoute = {
  key: string
  portal: "parent" | "student" | "announcements" | "teacher" | "notifications" | "security" | null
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
  }
  if (map[roleName]) return t(map[roleName] as never)
  if (roleName.toUpperCase().includes("ADMIN") || roleName.toUpperCase().includes("DIRECTOR")) {
    return t("roleAdmin" as never)
  }
  return roleName
}

export default function HomeScreen({
  schoolName,
  roleName,
  theme,
  onSignOut,
  onChangeSchool,
  onOpenPortal,
}: HomeScreenProps) {
  const { t } = useI18n()
  const supported = isSupportedRole(roleName)
  // Defence in depth: even for a supported role, drop any tile whose portal the
  // role may not open (keeps this list and roleRouting in agreement).
  const allowed = portalsForRole(roleName)
  const features = (ROLE_FEATURES[roleName ?? ""] ?? DEFAULT_FEATURES).filter(
    (feature) => !feature.portal || allowed.includes(feature.portal),
  )
  const label = roleLabel(roleName, t as never)

  if (!supported) {
    return (
      <View style={[styles.container, { backgroundColor: theme.primary }]}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={styles.school} numberOfLines={2}>
              {schoolName}
            </Text>
          </View>

          <View style={styles.unsupportedCard}>
            <Text style={styles.unsupportedTitle}>{t("unsupportedRoleTitle")}</Text>
            <Text style={styles.unsupportedBody}>{t("unsupportedRoleBody")}</Text>
            {isStaffRole(roleName) ? (
              <Text style={styles.unsupportedNote}>{t("unsupportedRoleStaffNote")}</Text>
            ) : null}
          </View>

          {/* School-wide announcements are safe for any signed-in account. */}
          <TapPressable
            label={t("featureAnnouncements")}
            onPress={() => onOpenPortal("announcements")}
            style={styles.tileFull}
          >
            <Text style={styles.tileTitle}>{t("featureAnnouncements")}</Text>
            <Text style={styles.tileHint}>{t("open")}</Text>
          </TapPressable>

          <TapPressable label={t("changeSchool")} onPress={onChangeSchool} style={styles.secondaryButton}>
            <Text style={styles.secondaryText}>{t("changeSchool")}</Text>
          </TapPressable>
          <TapPressable
            label={t("signOut")}
            onPress={onSignOut}
            style={[styles.button, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.buttonText}>{t("signOut")}</Text>
          </TapPressable>

          <Text style={styles.note}>ZENOVA mobile v{APP_VERSION}</Text>
        </ScrollView>
      </View>
    )
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.primary }]}>
      <FlatList
        data={features}
        keyExtractor={(feature) => feature.key}
        numColumns={2}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={styles.gridRow}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text style={styles.school} numberOfLines={1}>
                {schoolName}
              </Text>
              {label ? <Text style={styles.role}>{label}</Text> : null}
            </View>
            <Text style={styles.sectionTitle}>{t("dashboard")}</Text>
          </>
        }
        renderItem={({ item: feature }) => (
          <TapPressable
            label={t(feature.key as never)}
            onPress={() => (feature.portal ? onOpenPortal(feature.portal, feature.scan) : undefined)}
            style={styles.tile}
          >
            <Text style={styles.tileTitle}>{t(feature.key as never)}</Text>
            <Text style={styles.tileHint}>
              {feature.portal ? t("open") : t("featureComingSoon")}
            </Text>
          </TapPressable>
        )}
        ListFooterComponent={
          <>
            <TapPressable label={t("changeSchool")} onPress={onChangeSchool} style={styles.secondaryButton}>
              <Text style={styles.secondaryText}>{t("changeSchool")}</Text>
            </TapPressable>
            <TapPressable
              label={t("signOut")}
              onPress={onSignOut}
              style={[styles.button, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.buttonText}>{t("signOut")}</Text>
            </TapPressable>

            <Text style={styles.note}>ZENOVA mobile v{APP_VERSION}</Text>
          </>
        }
      />
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1 },
  content: { padding: space.xl, paddingTop: space.huge + space.xl, paddingBottom: space.xxxl },
  header: { alignItems: "center", marginBottom: space.xl },
  school: { ...typeScale.title, fontWeight: "800", color: colors.textOnDark, textAlign: "center" },
  role: {
    ...typeScale.label,
    fontWeight: "600",
    color: colors.onBand,
    marginTop: space.xs,
    backgroundColor: colors.chipBg,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  sectionTitle: { ...typeScale.body, fontWeight: "700", color: colors.onBand, marginBottom: space.md },
  gridRow: { justifyContent: "space-between" },
  tile: {
    width: "47%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: 84,
    ...elevation.card,
  },
  tileTitle: { ...typeScale.body, fontWeight: "700", color: colors.textPrimary },
  tileHint: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: space.xs },
  button: {
    borderRadius: radius.md,
    paddingVertical: space.md + 2,
    alignItems: "center",
    marginTop: space.xl,
  },
  secondaryButton: { alignItems: "center", marginTop: space.xl },
  secondaryText: { ...typeScale.label, fontWeight: "600", color: colors.textOnDark, textDecorationLine: "underline" },
  buttonText: { ...typeScale.bodyStrong, color: colors.textOnDark },
  tileFull: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: 84,
    ...elevation.card,
  },
  unsupportedCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.md + 6,
    marginBottom: space.lg,
    ...elevation.card,
  },
  unsupportedTitle: { ...typeScale.heading, fontWeight: "800", color: colors.textPrimary },
  unsupportedBody: { ...typeScale.body, fontWeight: "400", color: colors.textSecondary, marginTop: space.sm },
  unsupportedNote: { ...typeScale.caption, fontWeight: "600", color: colors.textSecondary, marginTop: space.md },
  note: { ...typeScale.caption, fontWeight: "400", color: colors.onBandMuted, textAlign: "center", marginTop: space.xxxl },
})
