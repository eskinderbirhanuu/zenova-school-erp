import { forwardRef } from "react"
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type AccessibilityRole,
} from "react-native"

import { HIT_SLOP } from "../../theme/tokens"

/**
 * The app's one tappable control.
 *
 * Wraps RN `Pressable` so the accessibility floor from `docs/APU_DESIGN_LANGUAGE.md`
 * cannot be forgotten at a call site: a label is **required**, the role defaults
 * to "button", and selectable controls can declare their state in one prop.
 * `pressable-label` / `pressable-role` / `pressable-state` in the design audit
 * are kept at zero by construction — screens never use raw `Pressable`.
 */
export interface TapPressableProps extends Omit<PressableProps, "accessibilityLabel" | "accessibilityRole" | "accessibilityState" | "role"> {
  /** What the control does — verb + object, localised. Always announced. */
  label: string
  /** Defaults to "button". */
  role?: AccessibilityRole
  /** Selected/toggled state for tabs, segmented modes, pickers. */
  selected?: boolean
}

export const TapPressable = forwardRef<React.ElementRef<typeof Pressable>, TapPressableProps>(
  function TapPressable({ label, role = "button", selected, disabled, hitSlop = HIT_SLOP, style, ...rest }, ref) {
    const state: { disabled?: boolean; selected?: boolean; checked?: boolean } = {}
    if (disabled) state.disabled = true
    if (selected !== undefined) {
      if (role === "checkbox") state.checked = selected
      else state.selected = selected
    }
    return (
      <Pressable
        ref={ref}
        accessibilityLabel={label}
        accessibilityRole={role}
        accessibilityState={Object.keys(state).length > 0 ? state : undefined}
        disabled={disabled}
        hitSlop={hitSlop}
        style={({ pressed, ...pressState }) => [
          typeof style === "function" ? style({ pressed, ...pressState }) : style,
          pressed && !disabled && typeof style !== "function" ? styles.pressed : undefined,
        ]}
        {...rest}
      />
    )
  },
)

const styles = StyleSheet.create({
  pressed: { opacity: 0.82 },
})
