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

export default function PortalScreen({ theme, title, subtitle, onBack, children }: PortalScreenProps) {
  const { t } = useI18n()
  return (
    <View style={[styles.container, { backgroundColor: theme.primary }]}>
      <View style={styles.header}>
        <TapPressable label={t("back")} onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>‹ {t("back")}</Text>
        </TapPressable>
        <Text style={styles.title} numberOfLines={1}>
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
  return (
    <View style={styles.state}>
      <ActivityIndicator size="large" color={colors.textOnDark} />
      <Text style={styles.stateText}>{label ?? t("loading")}</Text>
    </View>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <View style={styles.state}>
      <Text style={styles.errorText}>{message || t("loadFailed")}</Text>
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
  const h = Math.floor(mins / 60)
  return `${h}h`
}

export function SectionCard({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: space.huge,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  back: { minWidth: 70 },
  backText: { ...typeScale.label, color: colors.textOnDark },
  backSpacer: { minWidth: 70 },
  title: { ...typeScale.heading, fontWeight: "800", color: colors.textOnDark, flexShrink: 1, textAlign: "center" },
  subtitle: {
    ...typeScale.caption,
    fontWeight: "600",
    color: colors.bandTextSoft,
    textAlign: "center",
    marginBottom: space.sm,
  },
  content: { padding: space.lg, paddingBottom: space.giant },
  state: { alignItems: "center", paddingVertical: space.huge, paddingHorizontal: space.xxl },
  stateText: { ...typeScale.label, fontWeight: "400", color: colors.onBand, marginTop: space.md },
  errorText: { ...typeScale.label, fontWeight: "400", color: colors.textOnDark, textAlign: "center", marginBottom: space.lg },
  retry: {
    backgroundColor: colors.surface,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: 10,
  },
  retryText: { ...typeScale.label, color: colors.textPrimary },
  dim: { opacity: 0.7 },
  freshness: {
    alignSelf: "flex-start",
    backgroundColor: colors.chipBg,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.hair,
    marginBottom: space.md,
  },
  freshnessStale: { backgroundColor: colors.bandWarningChip },
  freshnessText: { ...typeScale.caption, fontWeight: "600", color: colors.textOnDark },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md + 2,
    padding: space.md + 2,
    marginBottom: space.md,
    ...elevation.card,
  },
  cardTitle: { ...typeScale.caption, fontWeight: "700", color: colors.textPrimary, marginBottom: space.sm },
})
