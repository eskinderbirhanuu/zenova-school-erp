import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"
import { TapPressable } from "./ui/pressable"

interface PortalScreenProps {
  theme: SchoolTheme
  title: string
  subtitle?: string
  onBack: () => void
  children: React.ReactNode
}

export default function PortalScreen({ title, subtitle, onBack, children }: PortalScreenProps) {
  const { t } = useI18n()
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TapPressable label={t("back")} onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>‹ {t("back")}</Text>
        </TapPressable>
        <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.backSpacer} />
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </View>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n()
  const message = label ?? t("loading")
  return (
    <View style={styles.state}>
      <ActivityIndicator size="large" color={colors.primary} accessibilityRole="progressbar" accessibilityLabel={message} />
      <Text style={styles.stateText}>{message}</Text>
    </View>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <View style={styles.state}>
      <Text role="alert" style={styles.errorText}>{message || t("loadFailed")}</Text>
      <TapPressable label={t("retry")} onPress={onRetry} style={({ pressed }) => [styles.retry, pressed && styles.dim]}>
        <Text style={styles.retryText}>{t("retry")}</Text>
      </TapPressable>
    </View>
  )
}

export function FreshnessBadge({ freshness }: { freshness: number | null }) {
  const { t } = useI18n()
  if (!freshness) return null
  const mins = Math.floor((Date.now() - freshness) / 60000)
  const stale = mins > 30
  return (
    <View style={[styles.freshness, stale && styles.freshnessStale]}>
      <Text style={styles.freshnessText}>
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
  return (
    <View style={styles.card}>
      {title ? <Text accessibilityRole="header" style={styles.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: space.xl,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  back: { minWidth: 70 },
  backText: { ...typeScale.label, color: colors.primary },
  backSpacer: { minWidth: 70 },
  title: { ...typeScale.heading, fontWeight: "800", color: colors.textPrimary, flexShrink: 1, textAlign: "center" },
  subtitle: {
    ...typeScale.caption,
    fontWeight: "600",
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: space.sm,
  },
  content: { padding: space.lg, paddingBottom: space.giant },
  state: { alignItems: "center", paddingVertical: space.huge, paddingHorizontal: space.xxl },
  stateText: { ...typeScale.label, fontWeight: "400", color: colors.textSecondary, marginTop: space.md },
  errorText: { ...typeScale.label, fontWeight: "400", color: colors.error, textAlign: "center", marginBottom: space.lg },
  retry: {
    backgroundColor: colors.accentSurface,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: 10,
  },
  retryText: { ...typeScale.label, color: colors.primary },
  dim: { opacity: 0.7 },
  freshness: {
    alignSelf: "flex-start",
    backgroundColor: colors.sunken,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.hair,
    marginBottom: space.md,
  },
  freshnessStale: { backgroundColor: colors.warningSurface },
  freshnessText: { ...typeScale.caption, fontWeight: "600", color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md + 2,
    padding: space.md + 2,
    marginBottom: space.md,
    ...elevation.card,
  },
  cardTitle: { ...typeScale.caption, fontWeight: "700", color: colors.textPrimary, marginBottom: space.sm },
})
