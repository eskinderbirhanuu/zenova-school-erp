import { StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import type { SchoolTheme } from "../theme/colors"
import { APP_VERSION } from "../config/app"
import { Card } from "../components/ui/card"
import { control, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface UpdateRequiredScreenProps {
  theme: SchoolTheme
  maintenance: boolean
  message: string
}

/**
 * Blocking notice: the app version is too old, or the school is in maintenance.
 * Painted on the school's brand colour, one surface card, no actions and no
 * partner strip (a blocked app must not advertise anything).
 */
export default function UpdateRequiredScreen({ theme, maintenance, message }: UpdateRequiredScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  return (
    <View style={[styles.container, { backgroundColor: theme.primary }]}>
      <View style={styles.frame}>
        <View style={[styles.mark, { backgroundColor: theme.primaryText }]}>
          <Text style={[styles.markText, { color: theme.primary }]}>{t("appName").slice(0, 1)}</Text>
        </View>
        <Card style={styles.card}>
          <Text accessibilityRole="header" style={[styles.title, { color: ui.text }]}>
            {maintenance ? t("maintenanceMode") : t("updateRequiredTitle")}
          </Text>
          <Text style={[styles.body, { color: ui.textMuted }]}>
            {maintenance ? message || t("maintenanceMode") : t("updateRequired")}
          </Text>
          <Text style={[styles.version, { color: ui.textSubtle }]}>
            {t("appVersion")}: {APP_VERSION}
          </Text>
        </Card>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  frame: { width: "100%", maxWidth: control.maxContentWidth, alignItems: "center", gap: space.lg },
  mark: {
    width: control.targetComfortable,
    height: control.targetComfortable,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  markText: { ...typeScale.title, fontWeight: "800" },
  card: { width: "100%", alignItems: "center", gap: space.md },
  title: { ...typeScale.title, textAlign: "center" },
  body: { ...typeScale.body, textAlign: "center" },
  version: { ...typeScale.caption, marginTop: space.xs },
})
