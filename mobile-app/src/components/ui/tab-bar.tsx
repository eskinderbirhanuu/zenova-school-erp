import { StyleSheet, Text, View } from "react-native"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { Icon, type IconName } from "./icon"
import { TapPressable } from "./pressable"

export interface TabItem {
  /** Stable key the screen switches on. */
  key: string
  /** Short label, localised ("Today", "Fees"). */
  label: string
  icon: IconName
}

interface TabBarProps {
  items: TabItem[]
  /** Key of the active tab. */
  active: string
  onSelect: (key: string) => void
}

/** Floating pill tab bar — four destinations at most, 68 pt tall. */
export function TabBar({ items, active, onSelect }: TabBarProps) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: theme.elevated, borderColor: theme.border }]}
    >
      {items.map((item) => {
        const selected = item.key === active
        const tint = selected ? theme.accent : theme.textSubtle
        return (
          <TapPressable
            key={item.key}
            label={item.label}
            role="tab"
            selected={selected}
            onPress={() => onSelect(item.key)}
            style={[styles.item, selected ? { backgroundColor: theme.accentSurface } : undefined]}
          >
            <Icon name={item.icon} size={20} color={tint} />
            <Text numberOfLines={1} style={[styles.label, { color: tint }]}>
              {item.label}
            </Text>
          </TapPressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    height: control.tabBar,
    borderRadius: radiusTokens.pill,
    borderWidth: 1,
    paddingHorizontal: space.xs,
  },
  item: {
    flex: 1,
    minHeight: 52,
    borderRadius: radiusTokens.card,
    alignItems: "center",
    justifyContent: "center",
    gap: space.hair,
  },
  label: { ...typeScale.caption, fontWeight: "600" },
})
