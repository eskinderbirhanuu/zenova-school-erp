import { StyleSheet, View } from "react-native"
import { control, radius as radiusTokens } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { Icon, type IconName } from "./icon"
import { TapPressable } from "./pressable"

interface IconButtonProps {
  icon: IconName
  /** What the button does, localised — always announced. */
  label: string
  onPress: () => void
  disabled?: boolean
  /** Small dot on the corner: something new to read (notifications). */
  dot?: boolean
  testID?: string
}

/** 44-pt circular icon button — back, notifications, overflow, language. */
export function IconButton({ icon, label, onPress, disabled = false, dot = false, testID }: IconButtonProps) {
  const theme = useTheme()
  return (
    <TapPressable
      testID={testID}
      label={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: theme.surface, borderColor: theme.border },
        pressed ? styles.pressed : undefined,
      ]}
    >
      <Icon name={icon} size={22} color={theme.text} />
      {dot ? (
        <View
          accessible={false}
          style={[styles.dot, { backgroundColor: theme.danger, borderColor: theme.surface }]}
        />
      ) : null}
    </TapPressable>
  )
}

const styles = StyleSheet.create({
  base: {
    width: control.iconButton,
    height: control.iconButton,
    borderRadius: radiusTokens.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.82 },
  dot: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 2,
  },
})
