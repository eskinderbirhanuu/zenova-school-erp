import type { StyleProp, ViewStyle } from "react-native"
import { useI18n, type Language } from "../../i18n"
import { SegmentedControl, type SegmentedOption } from "./segmented-control"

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
 * Compact language switch for the top-right of every pre-login screen.
 * Selection is persisted by the i18n provider and changes the app immediately.
 */
export function LanguageSwitch({ style }: LanguageSwitchProps) {
  const { language, setLanguage, t } = useI18n()
  return (
    <SegmentedControl
      options={LANGUAGE_OPTIONS}
      value={language}
      onChange={setLanguage}
      groupLabel={t("languageSetting")}
      style={style}
    />
  )
}

