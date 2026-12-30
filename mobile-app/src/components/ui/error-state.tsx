import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native"
import { space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { SecondaryButton } from "./button"

interface ErrorStateProps {
  message: string
  retryLabel: string
  onRetry: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * In-context error: plain words plus a retry action, announced to assistive
 * tech (`role="alert"`). Drafts and input stay intact around it.
 */
export function ErrorState({ message, retryLabel, onRetry, style }: ErrorStateProps) {
  const theme = useTheme()
  return (
    <View style={[styles.wrap, style]}>
      <Text role="alert" accessibilityLiveRegion="assertive" style={[styles.message, { color: theme.danger }]}>
        {message}
      </Text>
      <SecondaryButton label={retryLabel} onPress={onRetry} style={styles.action} />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xl,
    paddingHorizontal: space.xl,
  },
  message: { ...typeScale.body, textAlign: "center" },
  action: { marginTop: space.xs },
})
