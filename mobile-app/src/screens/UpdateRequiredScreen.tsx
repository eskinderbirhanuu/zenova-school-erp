import { StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { APP_VERSION } from "../config/app"
import { space, type as typeScale, elevation } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

interface UpdateRequiredScreenProps {
  theme: SchoolTheme
  maintenance: boolean
  message: string
}

export default function UpdateRequiredScreen({ theme, maintenance, message }: UpdateRequiredScreenProps) {
  const { t } = useI18n()
  return (
    <View style={[styles.container, { backgroundColor: theme.primary }]}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>
          {maintenance ? t("maintenanceMode") : t("updateRequiredTitle")}
        </Text>
        <Text style={styles.body}>
          {maintenance ? message || t("maintenanceMode") : t("updateRequired")}
        </Text>
        <Text style={styles.version}>
          {t("appVersion")}: {APP_VERSION}
        </Text>
      </View>
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: space.xxl,
    width: "100%",
    alignItems: "center",
    ...elevation.raised,
  },
  title: { ...typeScale.title, color: colors.textPrimary, textAlign: "center" },
  body: { ...typeScale.label, fontWeight: "400", color: colors.textSecondary, textAlign: "center", marginTop: 12 },
  version: { ...typeScale.caption, color: colors.textSecondary, marginTop: 20 },
})
