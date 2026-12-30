import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native"
import { space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { SecondaryButton } from "./button"

interface EmptyStateProps {
  title: string
  message?: string
  actionLabel?: string
  onAction?: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * Designed empty state: says why it is empty and offers the next step.
 * Never shown while the first load is still resolving.
 */
export function EmptyState({ title, message, actionLabel, onAction, style }: EmptyStateProps) {
  const theme = useTheme()
  return (
    <View style={[styles.wrap, style]}>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        {title}
      </Text>
      {message ? <Text style={[styles.message, { color: theme.textMuted }]}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <SecondaryButton label={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xxl,
    paddingHorizontal: space.xl,
  },
  title: { ...typeScale.heading, textAlign: "center" },
  message: { ...typeScale.body, textAlign: "center" },
  action: { marginTop: space.sm },
})
