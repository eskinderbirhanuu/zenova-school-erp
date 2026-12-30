import { StyleSheet, Text, View } from "react-native"
import { radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { Icon, type IconName } from "./icon"

export type BannerTone = "info" | "warning" | "danger" | "success"

interface BannerProps {
  /** The one line the user must know ("Offline — 3 marks will sync later"). */
  message: string
  tone?: BannerTone
  icon?: IconName
}

/** Full-width inline notice. Colour describes the state; the words carry it too. */
export function Banner({ message, tone = "info", icon }: BannerProps) {
  const theme = useTheme()
  const tones: Record<BannerTone, { background: string; foreground: string }> = {
    info: { background: theme.accentSurface, foreground: theme.accent },
    warning: { background: theme.warningSurface, foreground: theme.warning },
    danger: { background: theme.dangerSurface, foreground: theme.danger },
    success: { background: theme.successSurface, foreground: theme.success },
  }
  const { background, foreground } = tones[tone]
  return (
    <View style={[styles.banner, { backgroundColor: background }]} accessibilityLiveRegion="polite">
      {icon ? <Icon name={icon} size={18} color={foreground} /> : null}
      <Text style={[styles.text, { color: foreground }]}>{message}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radiusTokens.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  text: { ...typeScale.label, flex: 1 },
})
