import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"
import { radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { Icon, type IconName } from "./icon"
import { TapPressable } from "./pressable"

interface HeroProps {
  /** Small line above the number: what it is ("Fees due"). */
  label: string
  /** The one number this screen is about, already formatted and localised. */
  value: string
  /** Supporting line under the number (who it is for, when it is due). */
  detail?: string
  /** 0..1 — the paid share. Omit when there is nothing to measure. */
  progress?: number
  /** Row under the progress bar: e.g. "62% paid". */
  progressLabel?: string
  /** The single action, drawn as a white pill inside the card. */
  action?: { label: string; icon?: IconName; onPress: () => void }
  children?: ReactNode
}

/**
 * The brand hero card: the one number a user opens the app for. Solid brand
 * band with a soft corner disc instead of a gradient (the design language keeps
 * surfaces flat), radius 28, white type.
 */
export function Hero({ label, value, detail, progress, progressLabel, action, children }: HeroProps) {
  const theme = useTheme()
  const onBand = theme.brandBandText

  return (
    <View style={[styles.hero, { backgroundColor: theme.brandBand }]}>
      <View
        accessible={false}
        style={[styles.disc, { backgroundColor: theme.brandBandChip }]}
      />
      <Text style={[styles.label, { color: onBand }]}>{label}</Text>
      <Text style={[styles.value, { color: onBand }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {detail ? <Text style={[styles.detail, { color: theme.brandBandTextMuted }]}>{detail}</Text> : null}

      {progress !== undefined ? (
        <View style={styles.progressRow}>
          <View style={[styles.track, { backgroundColor: theme.brandBandChip }]}>
            <View
              style={[
                styles.fill,
                { backgroundColor: onBand, width: `${Math.max(0, Math.min(1, progress)) * 100}%` },
              ]}
            />
          </View>
          {progressLabel ? (
            <Text style={[styles.progressLabel, { color: theme.brandBandTextMuted }]}>{progressLabel}</Text>
          ) : null}
        </View>
      ) : null}

      {children}

      {action ? (
        <TapPressable
          label={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: onBand },
            pressed ? styles.pressed : undefined,
          ]}
        >
          {action.icon ? <Icon name={action.icon} size={18} color={theme.brandBand} /> : null}
          <Text style={[styles.actionLabel, { color: theme.brandBand }]}>{action.label}</Text>
        </TapPressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radiusTokens.hero,
    padding: space.xl,
    overflow: "hidden",
  },
  disc: {
    position: "absolute",
    right: -60,
    top: -60,
    width: 180,
    height: 180,
    borderRadius: 90,
  },
  label: { ...typeScale.label, opacity: 0.85 },
  value: { ...typeScale.figure, marginTop: space.xs },
  detail: { ...typeScale.label, fontWeight: "500", marginTop: space.xs },
  progressRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.md },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
  progressLabel: { ...typeScale.caption },
  action: {
    marginTop: space.lg,
    minHeight: 46,
    borderRadius: radiusTokens.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  actionLabel: { ...typeScale.bodyStrong, fontWeight: "700" },
  pressed: { opacity: 0.86 },
})
