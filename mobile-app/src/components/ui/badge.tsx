import { StyleSheet, Text, View } from "react-native"
import { radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info"

interface BadgeProps {
  label: string
  tone?: BadgeTone
}

/** A small status chip; status colours are used only for status. */
export function Badge({ label, tone = "neutral" }: BadgeProps) {
  const theme = useTheme()
  const tones: Record<BadgeTone, { background: string; foreground: string }> = {
    neutral: { background: theme.sunken, foreground: theme.textMuted },
    success: { background: theme.successSurface, foreground: theme.success },
    warning: { background: theme.warningSurface, foreground: theme.warning },
    danger: { background: theme.dangerSurface, foreground: theme.danger },
    info: { background: theme.infoSurface, foreground: theme.info },
  }
  const { background, foreground } = tones[tone]
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      <Text style={[styles.text, { color: foreground }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    height: 26,
    justifyContent: "center",
    borderRadius: radiusTokens.pill,
    paddingHorizontal: space.md,
  },
  text: { ...typeScale.caption, fontWeight: "600" },
})
