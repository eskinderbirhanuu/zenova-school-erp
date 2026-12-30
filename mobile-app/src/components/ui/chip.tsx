import { StyleSheet, Text, View } from "react-native"
import { radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { TapPressable } from "./pressable"

interface ChipProps {
  label: string
  /** Selected chips take the accent tint (the active child, the live filter). */
  selected?: boolean
  onPress?: () => void
}

/** 36-pt pill: a child's name, a filter, a quiet balance. Tappable or static. */
export function Chip({ label, selected = false, onPress }: ChipProps) {
  const theme = useTheme()
  const surface = {
    backgroundColor: selected ? theme.accentSurface : theme.surface,
    borderColor: selected ? "transparent" : theme.border,
  }
  const text = (
    <Text
      numberOfLines={1}
      style={[styles.text, { color: selected ? theme.accent : theme.text }]}
    >
      {label}
    </Text>
  )

  if (!onPress) {
    return (
      <View accessible={false} style={[styles.chip, surface]}>
        {text}
      </View>
    )
  }

  return (
    <TapPressable
      label={label}
      selected={selected}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, surface, pressed ? styles.pressed : undefined]}
    >
      {text}
    </TapPressable>
  )
}

const styles = StyleSheet.create({
  chip: {
    height: 36,
    borderRadius: radiusTokens.chip,
    borderWidth: 1,
    paddingHorizontal: space.md,
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
  },
  pressed: { opacity: 0.82 },
  text: { ...typeScale.label, fontWeight: "600" },
})
