import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"
import { TapPressable } from "./ui/pressable"
import { Card } from "./ui/card"

interface PortalScreenProps {
  theme: import("../theme/colors").SchoolTheme
  title: string
  subtitle?: string
  onBack: () => void
  children: React.ReactNode
}

/**
 * Shared chrome for the signed-in sub-screens (portals, notifications,
 * announcements, security, QR scan): a 48-pt Back control, the screen title,
 * an optional subtitle and a scrolling content column capped at 480 pt on
 * tablets. Every surface, border and text colour is a theme role, so the dark
 * scheme follows automatically. The partner strip is never shown on these
 * screens.
 */
export default function PortalScreen({ title, subtitle, onBack, children }: PortalScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <View style={styles.frame}>
        <View style={[styles.header, { borderBottomColor: ui.divider }]}>
          <TapPressable label={t("back")} onPress={onBack} style={styles.back}>
            <Text style={[styles.backText, { color: ui.accent }]}>‹ {t("back")}</Text>
          </TapPressable>
          <Text accessibilityRole="header" style={[styles.title, { color: ui.text }]} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.backSpacer} />
        </View>
        {subtitle ? <Text style={[styles.subtitle, { color: ui.textMuted }]}>{subtitle}</Text> : null}
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </View>
    </View>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n()
  const ui = useTheme()
  const message = label ?? t("loading")
  return (
    <View style={styles.state}>
      <ActivityIndicator size="large" color={ui.accent} accessibilityRole="progressbar" accessibilityLabel={message} />
      <Text style={[styles.stateText, { color: ui.textMuted }]}>{message}</Text>
    </View>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n()
  const ui = useTheme()
  return (
    <View style={styles.state}>
      <Text role="alert" style={[styles.errorText, { color: ui.danger }]}>
        {message || t("loadFailed")}
      </Text>
      <TapPressable
        label={t("retry")}
        onPress={onRetry}
        style={({ pressed }) => [
          styles.retry,
          { backgroundColor: ui.accentSurface, borderColor: ui.accent },
          pressed ? styles.dim : undefined,
        ]}
      >
        <Text style={[styles.retryText, { color: ui.accent }]}>{t("retry")}</Text>
      </TapPressable>
    </View>
  )
}

export function FreshnessBadge({ freshness }: { freshness: number | null }) {
  const { t } = useI18n()
  const ui = useTheme()
  if (!freshness) return null
  const mins = Math.floor((Date.now() - freshness) / 60000)
  const stale = mins > 30
  return (
    <View style={[styles.freshness, { backgroundColor: stale ? ui.warningSurface : ui.sunken }]}>
      <Text style={[styles.freshnessText, { color: stale ? ui.warning : ui.textMuted }]}>
        {t("updated")} {formatAge(mins)}
      </Text>
    </View>
  )
}

function formatAge(mins: number): string {
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins}m`
  return `${Math.floor(mins / 60)}h`
}

export function SectionCard({ title, children }: { title?: string; children: React.ReactNode }) {
  const ui = useTheme()
  return (
    <Card style={styles.card}>
      {title ? (
        <Text accessibilityRole="header" style={[styles.cardTitle, { color: ui.text }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </Card>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  frame: { flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: { minWidth: 48, minHeight: 48, justifyContent: "center" },
  backText: { ...typeScale.label, fontWeight: "700" },
  backSpacer: { minWidth: 48 },
  title: { ...typeScale.heading, fontWeight: "800", flexShrink: 1, textAlign: "center" },
  subtitle: { ...typeScale.caption, fontWeight: "600", textAlign: "center", paddingTop: space.sm },
  content: { padding: space.lg, paddingBottom: space.giant },
  state: { alignItems: "center", paddingVertical: space.huge, paddingHorizontal: space.xxl, gap: space.md },
  stateText: { ...typeScale.label, fontWeight: "400" },
  errorText: { ...typeScale.label, fontWeight: "400", textAlign: "center" },
  retry: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: space.xl,
    borderRadius: radiusTokens.md,
    borderWidth: 1,
  },
  retryText: { ...typeScale.label, fontWeight: "700" },
  dim: { opacity: 0.7 },
  freshness: {
    alignSelf: "flex-start",
    borderRadius: radiusTokens.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.hair,
    marginBottom: space.md,
  },
  freshnessText: { ...typeScale.caption, fontWeight: "600" },
  card: { padding: space.lg, marginBottom: space.md, gap: space.xs },
  cardTitle: { ...typeScale.caption, fontWeight: "700", marginBottom: space.xs },
})
