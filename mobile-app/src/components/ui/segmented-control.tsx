import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { TapPressable } from "./pressable"

export interface SegmentedOption<T extends string> {
  value: T
  /** Compact visible text (e.g. አማ | EN | OM). */
  label: string
  /** Full accessible name (e.g. "English"). */
  accessibilityLabel: string
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Accessible name of the group. */
  groupLabel: string
  style?: StyleProp<ViewStyle>
}

/**
 * Segmented control (language switch, login modes, portal tabs). The selected
 * segment is filled with the accent and declares `selected` to assistive tech.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  groupLabel,
  style,
}: SegmentedControlProps<T>) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={groupLabel}
      style={[styles.wrap, { backgroundColor: theme.surface, borderColor: theme.border }, style]}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <TapPressable
            key={option.value}
            label={option.accessibilityLabel}
            role="tab"
            selected={active}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.segment,
              { backgroundColor: active ? theme.accent : "transparent" },
              pressed && !active ? { backgroundColor: theme.accentSurface } : undefined,
            ]}
          >
            <Text style={[styles.segmentText, { color: active ? theme.accentText : theme.textMuted }]}>
              {option.label}
            </Text>
          </TapPressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: radiusTokens.pill,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.hair,
  },
  segment: {
    minHeight: control.segment,
    minWidth: control.targetComfortable,
    paddingHorizontal: space.md,
    borderRadius: radiusTokens.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: { ...typeScale.label },
})
