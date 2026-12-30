import type { ReactNode } from "react"
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native"
import { radius as radiusTokens, space } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

interface CardProps {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Test hook for the card surface. */
  testID?: string
}

/**
 * The one card surface: opaque `surface`, hairline `border`, 20-pt corners and
 * no drop shadow (hierarchy comes from the type ramp and grouping, not from
 * boxes inside boxes).
 */
export function Card({ children, style, testID }: CardProps) {
  const theme = useTheme()
  return (
    <View
      testID={testID}
      style={[
        styles.base,
        { backgroundColor: theme.surface, borderColor: theme.border },
        style,
      ]}
    >
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  base: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radiusTokens.card,
    padding: space.lg,
  },
})
