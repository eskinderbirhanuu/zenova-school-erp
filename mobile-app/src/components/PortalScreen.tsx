import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import { control, radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"
import { TapPressable } from "./ui/pressable"
import { Card } from "./ui/card"
import { SkeletonCard } from "./ui/skeleton"

interface PortalScreenProps {
  /** Kept for callers that still pass the school theme; colours come from useTheme(). */
  theme?: import("../theme/colors").SchoolTheme
  title: string
  subtitle?: string
  onBack: () => void
  /** Optional floating pill tab bar pinned under the content. */
  tabBar?: React.ReactNode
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
export default function PortalScreen({ title, subtitle, onBack, tabBar, children }: PortalScreenProps) {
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
        {tabBar ? <View style={styles.tabBarSlot}>{tabBar}</View> : null}
      </View>
    </View>
  )
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n()
  const ui = useTheme()
  const message = label ?? t("loading")
  return (
    <View
      style={styles.state}
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityLiveRegion="polite"
    >
      <SkeletonCard />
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
        <Text accessibilityRole="header" style={[styles.cardTitle, { color: ui.textMuted }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </Card>
  )
}

export interface PortalTabOption<T extends string> {
  value: T
  label: string
}

/**
 * Portal view tabs: one horizontally scrollable row of pill tabs so five tabs
 * never squeeze or wrap on a 360-pt phone (long Amharic/Oromo labels included).
 */
export function PortalTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: PortalTabOption<T>[]
  value: T
  onChange: (value: T) => void
}) {
  const ui = useTheme()
  return (
    <FlatList
      horizontal
      data={options}
      keyExtractor={(option) => option.value}
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerStyle={styles.tabsRow}
      style={styles.tabsScroll}
      renderItem={({ item: option }) => {
        const active = option.value === value
        return (
          <TapPressable
            label={option.label}
            role="tab"
            selected={active}
            onPress={() => onChange(option.value)}
            style={[
              styles.tab,
              {
                backgroundColor: active ? ui.accentSurface : ui.surface,
                borderColor: active ? ui.accent : ui.border,
              },
            ]}
          >
            <Text style={[styles.tabText, { color: active ? ui.accent : ui.textMuted }]} numberOfLines={1}>
              {option.label}
            </Text>
          </TapPressable>
        )
      }}
    />
  )
}

/** Small inset data tile: value on top, quiet label below. */
export function StatTile({ label, value }: { label: string; value: string }) {
  const ui = useTheme()
  return (
    <View style={[styles.statTile, { backgroundColor: ui.sunken }]}>
      <Text style={[styles.statValue, { color: ui.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: ui.textMuted }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  )
}

/** Label left, value right — the standard read-only data row in a card. */
export function DetailRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const ui = useTheme()
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailLabel, { color: ui.textMuted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[strong ? styles.detailStrong : styles.detailValue, { color: ui.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

/** Quiet inline empty note inside a card. */
export function EmptyNote({ children }: { children: string }) {
  const ui = useTheme()
  return <Text style={[styles.emptyNote, { color: ui.textMuted }]}>{children}</Text>
}

const styles = StyleSheet.create({
  tabBarSlot: { paddingHorizontal: space.md, paddingBottom: space.md },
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
  cardTitle: { ...typeScale.micro, marginBottom: space.xs },
  tabsScroll: { marginBottom: space.md },
  tabsRow: { gap: space.sm, paddingRight: space.sm },
  tab: {
    minHeight: control.segment,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radiusTokens.pill,
    borderWidth: 1,
  },
  tabText: { ...typeScale.label },
  statTile: {
    flex: 1,
    borderRadius: radiusTokens.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
    alignItems: "center",
    justifyContent: "center",
    gap: space.hair,
  },
  statValue: { ...typeScale.data, fontWeight: "800", textAlign: "center" },
  statLabel: { ...typeScale.caption, textAlign: "center" },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingVertical: space.xs,
  },
  detailLabel: { ...typeScale.caption, flexShrink: 1 },
  detailValue: { ...typeScale.label },
  detailStrong: { ...typeScale.label, fontWeight: "800" },
  emptyNote: { ...typeScale.caption, paddingVertical: space.xs },
})
