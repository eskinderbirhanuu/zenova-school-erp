import { StyleSheet, View, type DimensionValue } from "react-native"
import { radius as radiusTokens, space } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

interface SkeletonProps {
  /** Width of the placeholder bar ("55%", 120). */
  width?: DimensionValue
  /** Bar height — defaults to a text line. */
  height?: number
}

/** A grey bar that stands in for content while the first load runs. */
export function Skeleton({ width = "100%", height = 12 }: SkeletonProps) {
  const theme = useTheme()
  return (
    <View
      accessible={false}
      style={{
        width,
        height,
        borderRadius: radiusTokens.sm,
        backgroundColor: theme.skeleton,
      }}
    />
  )
}

/** The first-load shape of a list card: a heading bar and two lines. */
export function SkeletonCard() {
  const theme = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Skeleton width="55%" height={14} />
      <Skeleton width="90%" />
      <Skeleton width="70%" />
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radiusTokens.card,
    padding: space.lg,
    gap: space.md,
  },
})
