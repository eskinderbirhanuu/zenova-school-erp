import type { ReactNode } from "react"
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { TapPressable } from "./pressable"

interface ButtonProps {
  /** Verb + object, localised. Announced by screen readers and shown as the label. */
  label: string
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  /** Optional leading icon (decorative). */
  icon?: ReactNode
  style?: StyleProp<ViewStyle>
  testID?: string
  /** Stable accessible name when the visible label changes while busy (e.g. "Signing in..."). */
  accessibilityLabel?: string
}

/**
 * Primary action (one per screen). The disabled state is a readable filled
 * button — muted surface, hairline border, readable text — never a dimmed
 * accent fill whose label falls under 4.5:1.
 */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
  style,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const theme = useTheme()
  const inactive = disabled || loading
  const background = disabled ? theme.sunken : theme.accent
  const foreground = disabled ? theme.textMuted : theme.accentText
  const border = disabled ? theme.border : theme.accent

  return (
    <TapPressable
      testID={testID}
      label={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: background, borderColor: border },
        pressed && !inactive ? styles.pressed : undefined,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        icon
      ) : null}
      <Text style={[styles.label, { color: foreground }]}>{label}</Text>
    </TapPressable>
  )
}

/**
 * Secondary action: outlined, text-coloured label, same 52-pt height and
 * readable disabled state as the primary button.
 */
export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
  style,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const theme = useTheme()
  const inactive = disabled || loading
  const background = disabled ? theme.sunken : "transparent"
  const foreground = disabled ? theme.textMuted : theme.text
  const border = disabled ? theme.border : theme.borderStrong

  return (
    <TapPressable
      testID={testID}
      label={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: background, borderColor: border },
        pressed && !inactive ? [styles.pressed, { backgroundColor: theme.accentSurface }] : undefined,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        icon
      ) : null}
      <Text style={[styles.label, { color: foreground }]}>{label}</Text>
    </TapPressable>
  )
}

/**
 * Quiet third action ("Use a backup code instead", "Choose another school"):
 * no fill, no border, accent text — and still a 48-pt target.
 */
export function GhostButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  icon,
  style,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const theme = useTheme()
  const inactive = disabled || loading
  const foreground = disabled ? theme.textMuted : theme.accent

  return (
    <TapPressable
      testID={testID}
      label={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        styles.ghost,
        pressed && !inactive ? [styles.pressed, { backgroundColor: theme.accentSurface }] : undefined,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={foreground} />
      ) : icon ? (
        icon
      ) : null}
      <Text style={[styles.label, { color: foreground }]}>{label}</Text>
    </TapPressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: control.button,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    borderRadius: radiusTokens.button,
    borderWidth: 1,
  },
  ghost: {
    minHeight: control.targetComfortable,
    borderWidth: 0,
  },
  pressed: { opacity: 0.88 },
  label: { ...typeScale.bodyStrong, fontWeight: "700", textAlign: "center" },
})

