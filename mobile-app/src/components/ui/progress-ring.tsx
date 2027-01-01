import { StyleSheet, Text, View } from "react-native"
import Svg, { Circle } from "react-native-svg"
import { type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

interface ProgressRingProps {
  /** 0–100. Anything outside is clamped. */
  percent: number
  size?: number
  strokeWidth?: number
  /** Text shown inside the ring, e.g. "86%". */
  label?: string
  /** Small caption under the label. */
  caption?: string
  /** Screen-reader description of what the ring measures. */
  accessibilityLabel: string
}

/**
 * A ring that shows one percentage (attendance). The value is always readable
 * as text inside the ring, so the colour is never the only carrier of meaning.
 */
export function ProgressRing({
  percent,
  size = 96,
  strokeWidth = 10,
  label,
  caption,
  accessibilityLabel,
}: ProgressRingProps) {
  const ui = useTheme()
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const dash = (clamped / 100) * circumference

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ui.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ui.accent}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.center}>
        <Text style={[styles.label, { color: ui.text }]}>{label ?? `${Math.round(clamped)}%`}</Text>
        {caption ? (
          <Text style={[styles.caption, { color: ui.textMuted }]} numberOfLines={1}>
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  center: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  label: { ...typeScale.bodyStrong, fontWeight: "800" },
  caption: { ...typeScale.caption },
})
