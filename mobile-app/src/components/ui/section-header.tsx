import { StyleSheet, Text, View } from "react-native"
import { space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { TapPressable } from "./pressable"

interface SectionHeaderProps {
  /** Section name ("Recent results"). */
  title: string
  /** Optional quiet action on the right ("All"), always a real 44-pt target. */
  actionLabel?: string
  onAction?: () => void
}

/** Title + optional "All" link, the one way a list is introduced. */
export function SectionHeader({ title, actionLabel, onAction }: SectionHeaderProps) {
  const theme = useTheme()
  return (
    <View style={styles.row}>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      {actionLabel && onAction ? (
        <TapPressable label={actionLabel} onPress={onAction} style={styles.action}>
          <Text style={[styles.actionText, { color: theme.accent }]}>{actionLabel}</Text>
        </TapPressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { ...typeScale.heading, fontWeight: "700" },
  action: { minHeight: 44, justifyContent: "center", paddingLeft: space.md },
  actionText: { ...typeScale.label, fontWeight: "600" },
})
