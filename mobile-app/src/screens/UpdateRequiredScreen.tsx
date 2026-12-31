import { StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import type { SchoolTheme } from "../theme/colors"
import { APP_VERSION } from "../config/app"
import { PrimaryButton } from "../components/ui/button"
import { Icon } from "../components/ui/icon"
import { control, radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface UpdateRequiredScreenProps {
  theme: SchoolTheme
  maintenance: boolean
  message: string
  /** Maintenance only: re-check the remote config ("Try again"). */
  onRetry?: () => void
  /** Outdated build only: open the store listing ("Update app"). */
  onUpdate?: () => void
}

/**
 * Blocking notice, UX Pilot "Update Required" / "Maintenance": the brand chip,
 * the tinted icon disc, the headline and the operator's words, with one
 * full-width action at the bottom and no partner strip (a blocked app must not
 * advertise anything).
 */
export default function UpdateRequiredScreen({
  theme,
  maintenance,
  message,
  onRetry,
  onUpdate,
}: UpdateRequiredScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  const action = maintenance
    ? onRetry
      ? { label: t("tryAgain"), onPress: onRetry }
      : null
    : onUpdate
      ? { label: t("updateApp"), onPress: onUpdate }
      : null

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <View style={styles.frame}>
        <View style={styles.brandRow}>
          <View style={[styles.mark, { backgroundColor: theme.primary }]}>
            <Text style={[styles.markText, { color: theme.primaryText }]}>
              {t("appName").slice(0, 1)}
            </Text>
          </View>
          <Text style={[styles.wordmark, { color: ui.text }]}>{t("appName")}</Text>
        </View>

        <View style={styles.body}>
          <View
            style={[
              styles.disc,
              { backgroundColor: maintenance ? ui.warningSurface : ui.accentSurface },
            ]}
          >
            <Icon name={maintenance ? "alert" : "down"} size={34} color={maintenance ? ui.warning : ui.accent} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: ui.text }]}>
            {maintenance ? t("maintenanceMode") : t("updateRequiredTitle")}
          </Text>
          <Text style={[styles.message, { color: ui.textMuted }]}>
            {maintenance ? message || t("maintenanceMode") : t("updateRequired")}
          </Text>
          <Text style={[styles.version, { color: ui.textSubtle }]}>
            {t("appVersion")}: {APP_VERSION}
          </Text>
        </View>

        {action ? (
          <PrimaryButton label={action.label} onPress={action.onPress} style={styles.action} />
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: space.xl },
  frame: {
    flex: 1,
    width: "100%",
    maxWidth: control.maxContentWidth,
    alignSelf: "center",
    justifyContent: "space-between",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  mark: {
    width: control.brandMark,
    height: control.brandMark,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  markText: { ...typeScale.title, fontWeight: "800" },
  wordmark: { ...typeScale.title, letterSpacing: 1, fontWeight: "800" },
  body: { gap: space.md },
  disc: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.sm,
  },
  title: { ...typeScale.display, fontWeight: "800" },
  message: { ...typeScale.bodySm },
  version: { ...typeScale.caption, marginTop: space.xs },
  action: { width: "100%" },
})
