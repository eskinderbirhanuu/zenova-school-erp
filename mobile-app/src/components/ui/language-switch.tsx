import { useState } from "react"
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native"
import { useI18n, type Language } from "../../i18n"
import { control, radius as radiusTokens, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"
import { BottomSheet } from "./bottom-sheet"
import { Icon } from "./icon"
import { TapPressable } from "./pressable"
import type { SegmentedOption } from "./segmented-control"

interface LanguageSwitchProps {
  style?: StyleProp<ViewStyle>
}

// Endonyms: the same four labels in every language, so a speaker recognises
// their own language before they can read the app.
export const LANGUAGE_OPTIONS: SegmentedOption<Language>[] = [
  { value: "am", label: "አማ", accessibilityLabel: "አማርኛ" },
  { value: "en", label: "EN", accessibilityLabel: "English" },
  { value: "om", label: "OM", accessibilityLabel: "Afaan Oromoo" },
  { value: "ti", label: "ትግ", accessibilityLabel: "ትግርኛ" },
]

/**
 * Compact language control for the top-right of every screen.
 *
 * One small pill showing the active language (globe + short code). It takes no
 * space from the screen content and changes the language only when the user
 * taps it and picks a language from the sheet — never on hover or focus. The
 * selection is persisted by the i18n provider and applies immediately.
 */
export function LanguageSwitch({ style }: LanguageSwitchProps) {
  const { language, setLanguage, t } = useI18n()
  const ui = useTheme()
  const [open, setOpen] = useState(false)
  const current = LANGUAGE_OPTIONS.find((option) => option.value === language) ?? LANGUAGE_OPTIONS[1]

  return (
    <>
      <TapPressable
        label={t("languageSetting")}
        accessibilityHint={current.accessibilityLabel}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          { backgroundColor: ui.surface, borderColor: ui.border },
          pressed ? styles.pressed : undefined,
          style,
        ]}
      >
        <Icon name="globe" size={16} color={ui.textMuted} />
        <Text style={[styles.triggerText, { color: ui.text }]}>{current.label}</Text>
      </TapPressable>

      <BottomSheet
        visible={open}
        title={t("languageSetting")}
        closeLabel={t("close")}
        onClose={() => setOpen(false)}
      >
        <View style={styles.list}>
          {LANGUAGE_OPTIONS.map((option) => {
            const active = option.value === language
            return (
              <TapPressable
                key={option.value}
                label={option.accessibilityLabel}
                role="radio"
                selected={active}
                onPress={() => {
                  setLanguage(option.value)
                  setOpen(false)
                }}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: active ? ui.accentSurface : ui.surface,
                    borderColor: active ? ui.accent : ui.border,
                  },
                  pressed ? styles.pressed : undefined,
                ]}
              >
                <Text style={[styles.rowName, { color: ui.text }]}>{option.accessibilityLabel}</Text>
                <Text style={[styles.rowCode, { color: active ? ui.accent : ui.textMuted }]}>
                  {option.label}
                </Text>
              </TapPressable>
            )
          })}
        </View>
      </BottomSheet>
    </>
  )
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: control.segment,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radiusTokens.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  triggerText: { ...typeScale.label, fontWeight: "700" },
  pressed: { opacity: 0.85 },
  list: { gap: space.sm },
  row: {
    minHeight: control.targetComfortable,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radiusTokens.md,
    borderWidth: 1,
  },
  rowName: { ...typeScale.bodyStrong, flex: 1 },
  rowCode: { ...typeScale.label },
})
