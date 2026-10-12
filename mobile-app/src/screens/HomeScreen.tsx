import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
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
      <LinearGradient colors={theme.gradient} style={styles.container}>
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
          <Pressable
            onPress={() => onOpenPortal("announcements")}
            style={({ pressed }) => [styles.tile, styles.tileFull, pressed && styles.dim]}
          >
            <Text style={styles.tileTitle}>{t("featureAnnouncements")}</Text>
            <Text style={styles.tileHint}>{t("open")}</Text>
          </Pressable>

          <Pressable onPress={onChangeSchool} style={({ pressed }) => [styles.secondaryButton, pressed && styles.dim]}>
            <Text style={styles.secondaryText}>{t("changeSchool")}</Text>
          </Pressable>
          <Pressable
            onPress={onSignOut}
            style={({ pressed }) => [styles.button, { backgroundColor: theme.primary }, pressed && styles.dim]}
          >
            <Text style={styles.buttonText}>{t("signOut")}</Text>
          </Pressable>

          <Text style={styles.note}>ZENOVA mobile v{APP_VERSION}</Text>
        </ScrollView>
      </LinearGradient>
    )
  }

  return (
    <LinearGradient colors={theme.gradient} style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.school} numberOfLines={1}>
            {schoolName}
          </Text>
          {label ? <Text style={styles.role}>{label}</Text> : null}
        </View>

        <Text style={styles.sectionTitle}>{t("dashboard")}</Text>
        <View style={styles.grid}>
          {features.map((feature) => (
            <Pressable
              key={feature.key}
              onPress={() => (feature.portal ? onOpenPortal(feature.portal, feature.scan) : undefined)}
              style={({ pressed }) => [styles.tile, pressed && styles.dim]}
            >
              <Text style={styles.tileTitle}>{t(feature.key as never)}</Text>
              <Text style={styles.tileHint}>
                {feature.portal ? t("open") : t("featureComingSoon")}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable onPress={onChangeSchool} style={({ pressed }) => [styles.secondaryButton, pressed && styles.dim]}>
          <Text style={styles.secondaryText}>{t("changeSchool")}</Text>
        </Pressable>
        <Pressable
          onPress={onSignOut}
          style={({ pressed }) => [styles.button, { backgroundColor: theme.primary }, pressed && styles.dim]}
        >
          <Text style={styles.buttonText}>{t("signOut")}</Text>
        </Pressable>

        <Text style={styles.note}>ZENOVA mobile v{APP_VERSION}</Text>
      </ScrollView>
    </LinearGradient>
  )
}

const styles = createThemedStyles({
  container: { flex: 1 },
  content: { padding: 20, paddingTop: 64, paddingBottom: 32 },
  header: { alignItems: "center", marginBottom: 24 },
  school: { color: colors.textOnDark, fontSize: 24, fontWeight: "800", textAlign: "center" },
  role: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 14,
    marginTop: 6,
    fontWeight: "600",
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  sectionTitle: { color: "rgba(255,255,255,0.9)", fontSize: 15, fontWeight: "700", marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    width: "47%",
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 16,
    padding: 16,
    minHeight: 84,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  tileTitle: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  tileHint: { fontSize: 12, color: colors.textSecondary, marginTop: 6 },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 24,
  },
  secondaryButton: { alignItems: "center", marginTop: 20 },
  secondaryText: { color: colors.textOnDark, fontSize: 14, fontWeight: "600", textDecorationLine: "underline" },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  tileFull: { width: "100%" },
  unsupportedCard: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
  },
  unsupportedTitle: { fontSize: 17, fontWeight: "800", color: colors.textPrimary },
  unsupportedBody: { fontSize: 14, color: colors.textSecondary, marginTop: 8, lineHeight: 20 },
  unsupportedNote: { fontSize: 13, color: colors.textSecondary, marginTop: 10, fontWeight: "600" },
  dim: { opacity: 0.7 },
  note: { color: "rgba(255,255,255,0.7)", fontSize: 12, textAlign: "center", marginTop: 28 },
})
