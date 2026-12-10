import { FlatList, ScrollView, Text, View } from "react-native"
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

/**
 * One destination. The primary destination is rendered as a wide accent card so
 * the screen has a single obvious entry point; the rest read as a secondary grid.
 * The chevron only appears when the tile leads somewhere — an unopenable tile
 * carries its "coming soon" note instead of a dead affordance.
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
  const hero = variant === "hero"
  return (
    <TapPressable
      label={title}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        hero ? styles.hero : variant === "grid" ? styles.tile : styles.tileFull,
        !onPress && styles.tileMuted,
        pressed && styles.tilePressed,
      ]}
    >
      <View style={styles.tileRow}>
        <Text style={hero ? styles.heroTitle : styles.tileTitle} numberOfLines={2}>
          {title}
        </Text>
        {onPress ? <Text style={hero ? styles.heroChevron : styles.tileChevron}>›</Text> : null}
      </View>
      {hint ? <Text style={hero ? styles.heroHint : styles.tileHint}>{hint}</Text> : null}
    </TapPressable>
  )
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

  const open = (feature: FeatureRoute) =>
    feature.portal ? () => onOpenPortal(feature.portal!, feature.scan) : undefined

  const primary = features[0] ?? null
  const secondary = primary ? features.slice(1) : []

  const actionRow = (
    <View style={styles.actionRow}>
      <TapPressable label={t("changeSchool")} onPress={onChangeSchool} style={styles.secondaryButton}>
        <Text style={styles.secondaryText}>{t("changeSchool")}</Text>
      </TapPressable>
      <TapPressable
        label={t("signOut")}
        onPress={onSignOut}
        style={[styles.button, { backgroundColor: theme.primary }]}
      >
        <Text style={[styles.buttonText, { color: theme.primaryText }]}>{t("signOut")}</Text>
      </TapPressable>
    </View>
  )

  if (!supported) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.school} numberOfLines={2}>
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
          <FeatureTile
            title={t("featureAnnouncements")}
            hint={null}
            variant="full"
            onPress={() => onOpenPortal("announcements")}
          />

          {actionRow}

          <Text style={styles.note}>ZENOVA mobile v{APP_VERSION}</Text>
        </ScrollView>
      </View>
    )
  }

  return (
    <View style={styles.container}>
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
              <Text accessibilityRole="header" style={styles.school} numberOfLines={1}>
                {schoolName}
              </Text>
              {label ? <Text style={styles.role}>{label}</Text> : null}
            </View>
            {primary ? (
              <>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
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
              <Text accessibilityRole="header" style={styles.sectionTitle}>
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
            <Text style={styles.note}>ZENOVA mobile v{APP_VERSION}</Text>
          </>
        }
      />
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.xl, paddingTop: space.huge + space.xl, paddingBottom: space.xxxl },
  header: { alignItems: "center", marginBottom: space.xl },
  school: { ...typeScale.title, fontWeight: "800", color: colors.textPrimary, textAlign: "center" },
  role: {
    ...typeScale.label,
    fontWeight: "600",
    color: colors.primary,
    marginTop: space.xs,
    backgroundColor: colors.accentSurface,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  sectionTitle: {
    ...typeScale.caption,
    fontWeight: "700",
    color: colors.textSecondary,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: space.md,
    marginTop: space.xl,
  },
  gridRow: { justifyContent: "space-between" },
  hero: {
    width: "100%",
    backgroundColor: colors.accentSurface,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: 84,
    ...elevation.card,
  },
  heroTitle: { flexShrink: 1, ...typeScale.heading, fontWeight: "800", color: colors.primary },
  heroChevron: { ...typeScale.heading, fontWeight: "700", color: colors.primary },
  heroHint: { ...typeScale.caption, fontWeight: "600", color: colors.primary, marginTop: space.xs },
  tile: {
    width: "47%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: 84,
    marginBottom: space.md,
    ...elevation.card,
  },
  tileFull: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: 84,
    ...elevation.card,
  },
  tileRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  tileTitle: { flexShrink: 1, ...typeScale.body, fontWeight: "700", color: colors.textPrimary },
  tileChevron: { ...typeScale.body, fontWeight: "700", color: colors.textSecondary },
  tileHint: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: space.xs },
  tilePressed: { opacity: 0.82 },
  tileMuted: { opacity: 0.6 },
  actionRow: { flexDirection: "row", gap: space.md, marginTop: space.xl },
  button: {
    flexGrow: 1,
    borderRadius: radius.md,
    paddingVertical: space.md + 2,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { ...typeScale.bodyStrong },
  secondaryButton: {
    flexGrow: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: space.md + 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  secondaryText: { ...typeScale.bodyStrong, color: colors.primary },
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
  note: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, textAlign: "center", marginTop: space.xxxl },
})
