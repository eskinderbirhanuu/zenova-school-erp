import type { ReactNode } from "react"
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native"
import { control, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { Icon } from "./icon"
import { TapPressable } from "./pressable"

interface ListRowProps {
  title: string
  subtitle?: string
  onPress: () => void
  /** Defaults to the title; pass verb + object when the row does more than its title says. */
  accessibilityLabel?: string
  right?: ReactNode
  showChevron?: boolean
  style?: StyleProp<ViewStyle>
}

/**
 * A tappable list row: 56-pt minimum height, title + optional subtitle,
 * hairline separator and a chevron. Full-width rows highlight their background
 * on press (no squish).
 */
export function ListRow({
  title,
  subtitle,
  onPress,
  accessibilityLabel,
  right,
  showChevron = true,
  style,
}: ListRowProps) {
  const theme = useTheme()
  return (
    <TapPressable
      label={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: theme.divider },
        pressed ? { backgroundColor: theme.accentSurface } : undefined,
        style,
      ]}
    >
      <View style={styles.textWrap}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: theme.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {showChevron ? <Icon name="chevron" color={theme.textMuted} /> : null}
    </TapPressable>
  )
}

const styles = StyleSheet.create({
  row: {
    minHeight: control.listRow,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  textWrap: { flex: 1, gap: space.hair },
  title: { ...typeScale.bodyStrong },
  subtitle: { ...typeScale.caption },
})

