import { useState } from "react"
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

/** How many cells are drawn before the user has typed anything (the design's row). */
const MIN_BOXES = 6
/** A school code can be longer than six characters; the row grows, then stops. */
const MAX_BOXES = 16

interface CodeBoxesProps
  extends Pick<TextInputProps, "value" | "onChangeText" | "onSubmitEditing" | "autoFocus"> {
  /** Visible label and the accessibility name of the single input. */
  label: string
  error?: string
}

/**
 * One school-code field drawn as separate cells. The real input is a single
 * TextInput (paste, autocorrect-off, screen reader) laid over the cells, so a
 * code of any length up to MAX_BOXES stays one value — not six independent fields.
 */
export function CodeBoxes({ label, value = "", onChangeText, onSubmitEditing, error, autoFocus }: CodeBoxesProps) {
  const theme = useTheme()
  const [focused, setFocused] = useState(false)
  const text = String(value)
  const extra = text.length >= MIN_BOXES && text.length < MAX_BOXES ? 1 : 0
  const count = Math.min(MAX_BOXES, Math.max(MIN_BOXES, text.length + extra))
  const active = focused ? Math.min(text.length, count - 1) : -1

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text>
      <View style={styles.well}>
        <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: count }, (_, index) => {
            const char = text[index] ?? ""
            const isActive = index === active
            return (
              <View
                key={index}
                style={[
                  styles.box,
                  {
                    backgroundColor: theme.sunken,
                    borderColor: isActive ? theme.accent : theme.border,
                    borderWidth: isActive ? 2 : 1,
                  },
                ]}
              >
                <Text style={[styles.char, { color: theme.text }]}>{char ? char.toUpperCase() : ""}</Text>
              </View>
            )
          })}
        </View>
        <TextInput
          accessibilityLabel={label}
          value={text}
          onChangeText={(next) => onChangeText?.(next.replace(/\s+/g, "").slice(0, MAX_BOXES))}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={autoFocus}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          caretHidden
          maxLength={MAX_BOXES}
          style={[styles.capture, { color: theme.canvas }]}
        />
      </View>
      {error ? (
        <Text role="alert" accessibilityLiveRegion="polite" style={[styles.error, { color: theme.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  label: { ...typeScale.label },
  well: { position: "relative" },
  row: { flexDirection: "row", gap: space.sm },
  box: {
    flex: 1,
    height: control.codeBox,
    maxWidth: control.codeBox,
    borderRadius: radiusTokens.code,
    alignItems: "center",
    justifyContent: "center",
  },
  char: { ...typeScale.title, fontWeight: "700" },
  capture: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.02,
    fontSize: typeScale.title.fontSize,
  },
  error: { ...typeScale.caption },
})
