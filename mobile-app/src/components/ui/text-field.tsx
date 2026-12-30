import { useState, type ReactNode } from "react"
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

interface TextFieldProps
  extends Omit<TextInputProps, "style" | "accessibilityLabel" | "placeholderTextColor"> {
  /** Visible label, also the accessibility label of the input. */
  label: string
  /** Inline error under the field; announced. */
  error?: string
  hint?: string
  /** e.g. a show/hide password button. */
  rightAccessory?: ReactNode
  inputRef?: React.RefObject<React.ElementRef<typeof TextInput> | null>
  containerStyle?: StyleProp<ViewStyle>
}

/**
 * 56-pt labelled text input on the token surface: hairline input border,
 * accent focus ring, readable placeholder, inline error under the field and
 * preserved input on error.
 */
export function TextField({
  label,
  error,
  hint,
  rightAccessory,
  inputRef,
  containerStyle,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const theme = useTheme()
  const [focused, setFocused] = useState(false)
  const borderColor = error ? theme.danger : focused ? theme.accent : theme.inputBorder

  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
      <View
        style={[
          styles.box,
          {
            backgroundColor: theme.surface,
            borderColor,
            borderWidth: focused || error ? 2 : 1.5,
          },
        ]}
      >
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          placeholderTextColor={theme.placeholder}
          style={[styles.input, { color: theme.text }]}
          onFocus={(event) => {
            setFocused(true)
            onFocus?.(event)
          }}
          onBlur={(event) => {
            setFocused(false)
            onBlur?.(event)
          }}
          {...rest}
        />
        {rightAccessory ? <View style={styles.accessory}>{rightAccessory}</View> : null}
      </View>
      {error ? (
        <Text role="alert" accessibilityLiveRegion="polite" style={[styles.error, { color: theme.danger }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: theme.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  label: { ...typeScale.label },
  box: {
    minHeight: control.input,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radiusTokens.field,
    paddingHorizontal: space.lg,
  },
  input: {
    ...typeScale.body,
    flex: 1,
    minHeight: control.input,
    paddingVertical: space.md,
  },
  accessory: {
    minWidth: control.targetComfortable,
    minHeight: control.targetComfortable,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { ...typeScale.caption },
  hint: { ...typeScale.caption },
})
