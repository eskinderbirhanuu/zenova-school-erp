import { StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { useTheme } from "../theme/theme"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { Card } from "../components/ui/card"
import { GhostButton, PrimaryButton } from "../components/ui/button"
import { Icon } from "../components/ui/icon"

interface SchoolLockedScreenProps {
  /** The operator's own sentence, when the school wrote one. */
  message?: string | null
  onRetry: () => void
  onChangeSchool: () => void
}

/**
 * Screen 10 of the 2026 design: the school's licence is suspended, revoked or
 * expired, so the Control Center will not serve its users. Calm, no blame, no
 * technical words — the app never explains licence mechanics, it only shows
 * what the school office said and the two ways forward.
 */
export default function SchoolLockedScreen({ message, onRetry, onChangeSchool }: SchoolLockedScreenProps) {
  const { t } = useI18n()
  const theme = useTheme()
  const reason = (message ?? "").trim()

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <View style={[styles.illus, { backgroundColor: theme.warningSurface }]}>
        <Icon name="lock" size={52} color={theme.warning} />
      </View>

      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        {t("schoolLockedTitle")}
      </Text>
      <Text style={[styles.body, { color: theme.textMuted }]}>{t("schoolLocked")}</Text>

      {reason.length > 0 ? (
        <Card style={styles.reason}>
          <Text style={[styles.reasonLabel, { color: theme.textMuted }]}>{t("schoolLockedReason")}</Text>
          <Text style={[styles.reasonText, { color: theme.text }]}>{reason}</Text>
        </Card>
      ) : null}

      <View style={styles.actions}>
        <PrimaryButton label={t("tryAgain")} onPress={onRetry} icon={<Icon name="refresh" size={18} color={theme.accentText} />} />
        <GhostButton label={t("changeSchool")} onPress={onChangeSchool} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: space.xl,
    gap: space.md,
  },
  illus: {
    width: 120,
    height: 120,
    borderRadius: radiusTokens.pill,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: space.sm,
  },
  title: { ...typeScale.title, textAlign: "center" },
  body: { ...typeScale.bodySm, textAlign: "center" },
  reason: { marginTop: space.sm },
  reasonLabel: { ...typeScale.caption, fontWeight: "600" },
  reasonText: { ...typeScale.bodySm, marginTop: space.xs },
  actions: { marginTop: space.lg, gap: space.sm },
})
